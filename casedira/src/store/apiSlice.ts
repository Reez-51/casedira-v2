import { createApi } from '@reduxjs/toolkit/query/react'
import { baseQueryWithReauth } from './baseQuery'

/**
 * The one RTK Query API for the whole app. Endpoints go in `endpoints` below, or are added
 * from feature files with `apiSlice.injectEndpoints({ endpoints: (build) => ({ ... }) })`.
 *
 * TODO(routes): add `tagTypes` and endpoints once the backend routes are decided.
 */
export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  // Field work: when signal comes back, refresh whatever is on screen.
  refetchOnReconnect: true,
  endpoints: () => ({}),
})
