import { useState } from 'react'
import { useNavigate } from 'react-router'
import { BigButton } from '../../components/BigButton'
import { Screen } from '../../components/Screen'
import type { Role } from '../../types'
import { LoginForm } from './LoginForm'

export function HomePage() {
  const navigate = useNavigate()
  const [role, setRole] = useState<Role | null>(null)

  if (role) return <LoginForm role={role} onBack={() => setRole(null)} />

  return (
    <Screen title="온달">
      <p>어떤 분이신가요?</p>
      <BigButton className="min-h-28" onClick={() => setRole('elder')}>
        도움이 필요해요
        <span className="block text-xl font-normal">어르신·장애인</span>
      </BigButton>
      <BigButton tone="plain" className="min-h-28" onClick={() => setRole('ondal')}>
        도움을 드릴게요
        <span className="block text-xl font-normal">온달</span>
      </BigButton>
      <BigButton tone="plain" className="min-h-28" onClick={() => setRole('guardian')}>
        가족을 살펴볼게요
        <span className="block text-xl font-normal">보호자</span>
      </BigButton>
      <BigButton tone="plain" className="min-h-28" onClick={() => navigate('/visit')}>
        어르신 댁에 찾아와 주세요
        <span className="block text-xl font-normal">가족·이웃·복지관 신청, 로그인 없이</span>
      </BigButton>
      <div className="mt-auto">
        <BigButton tone="quiet" onClick={() => setRole('center')}>
          주민센터 담당자 로그인
        </BigButton>
      </div>
    </Screen>
  )
}
