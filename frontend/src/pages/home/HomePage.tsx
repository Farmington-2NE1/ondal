import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { resetDemo } from '../../api/auth'
import { BigButton } from '../../components/BigButton'
import { Screen } from '../../components/Screen'
import type { Role } from '../../types'
import { LoginForm } from './LoginForm'

const SPLASH_MS = 1200

export function HomePage() {
  const navigate = useNavigate()
  const [splash, setSplash] = useState(true)
  const [role, setRole] = useState<Role | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), SPLASH_MS)
    return () => clearTimeout(timer)
  }, [])

  if (splash) {
    return (
      <main className="grid flex-1 place-content-center gap-4 text-center">
        <img src="/icons/icon.svg" alt="" className="mx-auto size-32 rounded-3xl" />
        <h1 className="text-4xl font-bold">온달</h1>
        <p>말 한마디로 부르는 따뜻한 이웃</p>
      </main>
    )
  }

  if (role) return <LoginForm role={role} onBack={() => setRole(null)} />

  return (
    <Screen title="어떤 분이신가요?">
      <BigButton className="min-h-28 text-2xl" onClick={() => setRole('elder')}>
        도움이 필요해요
        <span className="block text-xl font-normal">어르신·장애인</span>
      </BigButton>
      <BigButton tone="plain" className="min-h-28 text-2xl" onClick={() => setRole('ondal')}>
        도움을 드릴게요
        <span className="block text-xl font-normal">온달</span>
      </BigButton>
      <BigButton tone="plain" className="min-h-28 text-2xl" onClick={() => setRole('guardian')}>
        가족을 살펴볼게요
        <span className="block text-xl font-normal">보호자</span>
      </BigButton>
      <BigButton tone="plain" className="min-h-28 text-2xl" onClick={() => navigate('/visit')}>
        어르신 댁에 찾아와 주세요
        <span className="block text-xl font-normal">가족·이웃·복지관 신청, 로그인 없이</span>
      </BigButton>
      <div className="mt-auto">
        <BigButton tone="quiet" onClick={() => setRole('center')}>
          주민센터 담당자 로그인
        </BigButton>
        <BigButton tone="quiet" onClick={resetDemo}>
          시연 데이터 처음으로
        </BigButton>
      </div>
    </Screen>
  )
}
