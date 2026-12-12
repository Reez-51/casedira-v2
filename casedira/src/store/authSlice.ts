import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

/**
 * Tokens live in memory only. This project does not use localStorage / sessionStorage
 * (see CLAUDE.md), so a page reload starts signed out.
 */
export interface AuthState {
  accessToken: string | null
  refreshToken: string | null
}

/** What the server sends back from login / token refresh. */
export interface Tokens {
  accessToken: string
  /** Omit if the server doesn't rotate refresh tokens: the old one is kept. */
  refreshToken?: string
}

const SIGNED_OUT: AuthState = { accessToken: null, refreshToken: null }

const authSlice = createSlice({
  name: 'auth',
  initialState: SIGNED_OUT,
  reducers: {
    /** Use for login success and for token refresh. */
    tokensReceived(state, action: PayloadAction<Tokens>) {
      state.accessToken = action.payload.accessToken
      if (action.payload.refreshToken) state.refreshToken = action.payload.refreshToken
    },
    /** Also wipes the API cache (see the listener in store.ts) so the next user never sees old cases. */
    loggedOut() {
      return SIGNED_OUT
    },
  },
})

export const { tokensReceived, loggedOut } = authSlice.actions
export default authSlice.reducer

type WithAuth = { auth: AuthState }
export const selectAccessToken = (state: WithAuth) => state.auth.accessToken
export const selectRefreshToken = (state: WithAuth) => state.auth.refreshToken
export const selectIsSignedIn = (state: WithAuth) => Boolean(state.auth.accessToken)
