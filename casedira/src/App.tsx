import { Route, Routes } from 'react-router-dom'
import Layout from './component/Layout'
import Dashboard from './pages/Dashboard'
import Placeholder from './pages/Placeholder'
import { AppProvider } from './state/AppProvider'

function App() {
  return (
    <AppProvider>
      <Routes>
        <Route element={<Layout />}>
          {/* The dashboard doubles as the case list and the follow-up list for now. */}
          <Route index element={<Dashboard />} />
          <Route path="cases" element={<Dashboard />} />
          <Route path="follow-ups" element={<Dashboard />} />

          <Route path="community-members" element={<Placeholder title="Community members" />} />
          <Route path="intake-links" element={<Placeholder title="Intake links" />} />
          <Route path="settings" element={<Placeholder title="Settings" />} />
          <Route path="faq" element={<Placeholder title="FAQ" />} />
          <Route path="help" element={<Placeholder title="Contact us / Help" />} />

          <Route
            path="logout"
            element={
              <Placeholder title="You are signed out">
                Connect your sign-in service to enable this.
              </Placeholder>
            }
          />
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
