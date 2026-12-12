import { configureStore, createListenerMiddleware } from '@reduxjs/toolkit'
import { setupListeners } from '@reduxjs/toolkit/query/react'
import { apiSlice } from './apiSlice'
import authReducer, { loggedOut } from './authSlice'

// Signing out must also forget every cached response: it is other people's legal cases.
const listener = createListenerMiddleware()
listener.startListening({
  actionCreator: loggedOut,
  effect: (_action, { dispatch }) => {
    dispatch(apiSlice.util.resetApiState())
  },
})

export const store = configureStore({
  reducer: {
    [apiSlice.reducerPath]: apiSlice.reducer,
    auth: authReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().prepend(listener.middleware).concat(apiSlice.middleware),
})

// Enables `refetchOnReconnect` / `refetchOnFocus` on the API.
setupListeners(store.dispatch)

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
