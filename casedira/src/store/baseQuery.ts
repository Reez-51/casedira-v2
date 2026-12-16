import { Mutex } from 'async-mutex'
import {
  fetchBaseQuery,
  type BaseQueryApi,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react'
import {
  loggedOut,
  selectAccessToken,
  selectRefreshToken,
  tokensReceived,
  type Tokens,
} from './authSlice'
import type { RootState } from './store'
import { API_BASE_URL } from '../http/config'

/** The one API address (src/http/config.ts; override with VITE_API_BASE_URL). */
export const API_BASE: string = API_BASE_URL

/** TODO(routes): confirm the refresh endpoint, its request body and its response shape. */
const REFRESH_PATH = '/auth/refresh'

// The one place that casts the untyped `getState()` to our RootState.
type HasState = Pick<BaseQueryApi, 'getState'>
const accessTokenOf = ({ getState }: HasState) => selectAccessToken(getState() as RootState)
const refreshTokenOf = ({ getState }: HasState) => selectRefreshToken(getState() as RootState)

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE,
  // The refresh token is the backend's httpOnly cookie: the browser only sends it with this.
  credentials: 'include',
  prepareHeaders: (headers, api) => {
    const token = accessTokenOf(api)
    if (token) headers.set('Authorization', 'Bearer ' + token)
    return headers
  },
})

/* ===== RE-AUTH WITH A MUTEX =====
   When the access token expires, several requests usually fail with 401 at the same time.
   Only ONE of them may call the refresh endpoint. With rotating refresh tokens, a second
   refresh would present an already-used token and the server could kill the whole session.
   So: the first 401 takes the lock and refreshes; the others wait on the lock, then simply
   retry with the new token. */
const mutex = new Mutex()

/** Only these mean "the server really rejected this session". 5xx / timeouts / no network do not. */
const REJECTED = [400, 401, 403]
const isRejection = (error?: FetchBaseQueryError) =>
  typeof error?.status === 'number' && REJECTED.includes(error.status)

async function refreshTokens(
  api: BaseQueryApi,
  extraOptions: Parameters<typeof rawBaseQuery>[2],
) {
  const refreshToken = refreshTokenOf(api)
  if (!refreshToken) {
    api.dispatch(loggedOut())
    return
  }

  // Uses rawBaseQuery (not the wrapper below) so a failing refresh can't trigger another refresh.
  const res = await rawBaseQuery(
    { url: REFRESH_PATH, method: 'POST', body: { refreshToken } },
    api,
    extraOptions,
  )

  const tokens = res.data as Tokens | undefined
  if (tokens?.accessToken) {
    api.dispatch(tokensReceived(tokens))
  } else if (isRejection(res.error)) {
    api.dispatch(loggedOut())
  }
  // Otherwise (no signal, timeout, server error) keep the session: a field worker who is
  // offline must not be signed out just because the refresh call couldn't get through.
}

export const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  // If a refresh is in progress, don't send a request that is about to be rejected.
  await mutex.waitForUnlock()

  const tokenUsed = accessTokenOf(api)
  const result = await rawBaseQuery(args, api, extraOptions)

  // Only an authenticated request can be "re-authenticated". A 401 on a request that sent no
  // token (e.g. a wrong password on login) is a normal answer: pass it straight through.
  if (result.error?.status !== 401 || !tokenUsed) return result

  if (mutex.isLocked()) {
    await mutex.waitForUnlock()
  } else {
    const release = await mutex.acquire()
    try {
      // Another request may have refreshed while ours was in flight. Refresh only if the
      // token is still the one that just failed.
      if (accessTokenOf(api) === tokenUsed) {
        await refreshTokens(api, extraOptions)
      }
    } finally {
      release()
    }
  }

  // Retry once, and only if we actually have a different token to try.
  const tokenNow = accessTokenOf(api)
  if (!tokenNow || tokenNow === tokenUsed) return result
  return rawBaseQuery(args, api, extraOptions)
}
