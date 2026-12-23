import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { DashboardPrototype } from './prototype-dashboard/DashboardPrototype'
import './styles/dashboard.css'

const root = document.getElementById('root')

if (!root) {
  throw new Error('Missing #root element for the Dashboard prototype')
}

createRoot(root).render(
  <StrictMode>
    <DashboardPrototype />
  </StrictMode>,
)
