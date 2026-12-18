import { Navigate, Route, Routes } from 'react-router'
import { GuestOnly } from './auth/GuestOnly'
import { RequireRole } from './auth/RequireRole'
import { SessionProvider } from './auth/SessionProvider'
import { CenterPage } from './pages/center/CenterPage'
import { ElderPage } from './pages/elder/ElderPage'
import { GuardianPage } from './pages/guardian/GuardianPage'
import { HomePage } from './pages/home/HomePage'
import { JoinPage } from './pages/join/JoinPage'
import { OndalPage } from './pages/ondal/OndalPage'
import { SharePage } from './pages/share/SharePage'
import { VisitApplyPage } from './pages/visit/VisitApplyPage'
import { VisitStatusPage } from './pages/visit/VisitStatusPage'
import { ROLE_HOME } from './types'

export function App() {
  return (
    // 넓은 화면에서도 휴대폰 너비로 보여 준다.
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-white text-2xl text-gray-900">
      <SessionProvider>
        <Routes>
          <Route element={<GuestOnly />}>
            <Route path="/" element={<HomePage />} />
          </Route>
          <Route element={<RequireRole role="elder" />}>
            <Route path={ROLE_HOME.elder} element={<ElderPage />} />
          </Route>
          <Route element={<RequireRole role="ondal" />}>
            <Route path={ROLE_HOME.ondal} element={<OndalPage />} />
          </Route>
          <Route element={<RequireRole role="guardian" />}>
            <Route path={ROLE_HOME.guardian} element={<GuardianPage />} />
          </Route>
          <Route element={<RequireRole role="center" />}>
            <Route path={ROLE_HOME.center} element={<CenterPage />} />
          </Route>
          <Route path="/visit" element={<VisitApplyPage />} />
          <Route path="/visit/:token" element={<VisitStatusPage />} />
          <Route path="/join/:token" element={<JoinPage />} />
          <Route path="/share/:token" element={<SharePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SessionProvider>
    </div>
  )
}
