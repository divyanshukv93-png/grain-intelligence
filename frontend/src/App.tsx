import { BrowserRouter, Route, Routes } from 'react-router-dom'
import AppShell from './layouts/AppShell'
import Overview from './pages/Overview'
import ModulePage from './pages/ModulePage'
import Marketplace from './pages/Marketplace'
import Certificates from './pages/Certificates'
import { NAV } from './nav'
import Login from './pages/Login'
import About from './pages/About'
import { useAuth } from './contexts/RoleContext'
import { SkeletonPage } from './components/ui/Skeleton'

export default function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="p-8">
        <SkeletonPage />
      </div>
    )
  }

  if (!user) return <Login />

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Overview />} />

          <Route path="/marketplace" element={<Marketplace />} />

          <Route path="/certificates" element={<Certificates />} />

          <Route path="/about" element={<About />} />

          {NAV
            .filter(
              item =>
                !['/', '/marketplace', '/certificates', '/about'].includes(
                  item.path,
                ),
            )
            .map(item => (
              <Route
                key={item.key}
                path={item.path}
                element={<ModulePage navKey={item.key} />}
              />
            ))}
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

