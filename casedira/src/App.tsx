import { Route, Routes } from 'react-router-dom'
import Layout from './component/Layout'
import Dashboard from './pages/Dashboard'
import Placeholder from './pages/Placeholder'
import { APP_ROUTES, type AppRoute } from './routes'
import { AppProvider } from './state/AppProvider'

function pageFor(route: AppRoute) {
  switch (route.page) {
    case 'caseList':
      return <Dashboard />
    case 'signedOut':
      return (
        <Placeholder title="You are signed out">
          Connect your sign-in service to enable this.
        </Placeholder>
      )
    case 'placeholder':
      return <Placeholder title={route.label} />
  }
}

function App() {
  return (
    <AppProvider>
      <Routes>
        <Route element={<Layout />}>
          {APP_ROUTES.map((route) => (
            <Route key={route.path} path={route.path} element={pageFor(route)} />
          ))}
          <Route
            path="*"
            element={<Placeholder title="Page not found">That page does not exist.</Placeholder>}
          />
        </Route>
      </Routes>
    </AppProvider>
  )
}

export default App
