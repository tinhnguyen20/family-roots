import { AuthProvider } from './auth/AuthContext'
import { FamilyTreeApp } from './family-tree/FamilyTreeApp'

function App() {
  return (
    <AuthProvider>
      <FamilyTreeApp />
    </AuthProvider>
  )
}

export default App
