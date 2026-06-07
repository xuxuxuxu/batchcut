import { Routes, Route } from 'react-router'
import { AppShell } from './components/layout/AppShell'
import { Dashboard } from './pages/Dashboard'
import { TaskDetail } from './pages/TaskDetail'
import { Settings } from './pages/Settings'
import { Templates } from './pages/Templates'
import { BatchTask } from './pages/BatchTask'
import { TemplateEditor } from './pages/TemplateEditor'
import { AvatarModels } from './pages/AvatarModels'
import { AvatarGenerate } from './pages/AvatarGenerate'
import { AssetLibrary } from './pages/AssetLibrary'
import { AvatarVideos } from './pages/AvatarVideos'
import { BatchVideos } from './pages/BatchVideos'

export function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/tasks/:id" element={<TaskDetail />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/templates" element={<Templates />} />
        <Route path="/templates/editor" element={<TemplateEditor />} />
        <Route path="/templates/editor/:id" element={<TemplateEditor />} />
        <Route path="/batch" element={<BatchTask />} />
        <Route path="/avatars" element={<AvatarModels />} />
        <Route path="/avatars/generate" element={<AvatarGenerate />} />
        <Route path="/assets" element={<AssetLibrary />} />
        <Route path="/videos/avatar" element={<AvatarVideos />} />
        <Route path="/videos/batch" element={<BatchVideos />} />
      </Routes>
    </AppShell>
  )
}
