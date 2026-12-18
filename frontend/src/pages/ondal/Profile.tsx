import { useState } from 'react'
import { getOndal } from '../../api/people'
import { BigButton } from '../../components/BigButton'
import { BlockedList } from '../../components/BlockedList'
import { LogoutButton } from '../../components/LogoutButton'
import { Loading, RetryMessage } from '../../components/messages'
import { Notice } from '../../components/Notice'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { CATEGORIES, CATEGORY_LABEL } from '../../types'
import { Availability } from './Availability'

export function Profile({ ondalId }: { ondalId: string }) {
  const {
    data: ondal,
    error,
    refresh,
  } = useLive(ondalId, (signal) => getOndal(ondalId, { signal }))
  const [editing, setEditing] = useState(false)

  if (!ondal) {
    return (
      <Screen title="내 정보" center>
        {error ? <RetryMessage text={error.message} onRetry={refresh} /> : <Loading />}
        <LogoutButton />
      </Screen>
    )
  }
  if (editing) {
    return <Availability ondal={ondal} refresh={refresh} onBack={() => setEditing(false)} />
  }

  const experience = CATEGORIES.filter((category) => ondal.category_experience[category])
  return (
    <Screen title="내 정보">
      {ondal.approval_status === 'pending' && (
        <Notice warn>가입 승인을 기다리고 있어요. 승인되면 요청을 받을 수 있어요.</Notice>
      )}
      {ondal.approval_status === 'rejected' && (
        <Notice warn>가입이 승인되지 않았어요. 주민센터에 문의해 주세요.</Notice>
      )}
      <section className="t-body grid gap-2 break-keep rounded-card border-2 border-primary bg-primary-soft p-5 text-center">
        <h2 className="font-bold">온달 지수</h2>
        <p className="text-[length:48px] font-bold text-primary-pressed">
          {ondal.ondal_index}
        </p>
        <p>
          {ondal.help_count === 0 ? '첫 활동을 시작해 보세요' : `${ondal.help_count}번 활동`}
          {ondal.rating_count > 0 && ` · 별점 ${ondal.rating_avg.toFixed(1)}`}
        </p>
      </section>
      {ondal.intro && <p className="t-body break-keep">{ondal.intro}</p>}
      <dl className="t-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 break-keep rounded-card border border-line shadow-card bg-card p-5">
        <dt className="text-sub">할 수 있는 일</dt>
        <dd>{ondal.skills.map((skill) => CATEGORY_LABEL[skill]).join(', ')}</dd>
        <dt className="text-sub">해 본 일</dt>
        <dd>
          {experience.length
            ? experience
                .map((c) => `${CATEGORY_LABEL[c]} ${ondal.category_experience[c]}번`)
                .join(', ')
            : '아직 없어요'}
        </dd>
        <dt className="text-sub">차량</dt>
        <dd>{ondal.has_car ? '있어요' : '없어요'}</dd>
        <dt className="text-sub">휠체어</dt>
        <dd>{ondal.wheelchair_capable ? '도울 수 있어요' : '어려워요'}</dd>
        <dt className="text-sub">활동</dt>
        <dd>{ondal.active ? '요청을 받고 있어요' : '쉬고 있어요'}</dd>
      </dl>
      <BigButton tone="plain" onClick={() => setEditing(true)}>
        활동 시간·지역 바꾸기
      </BigButton>
      <BlockedList />
      <LogoutButton />
    </Screen>
  )
}
