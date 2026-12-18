import { applyRecruitment, listRecruitments } from '../../api/recruitment'
import { BigButton } from '../../components/BigButton'
import { ErrorText, Loading, RetryMessage } from '../../components/messages'
import { Notice } from '../../components/Notice'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { useLive } from '../../hooks/useLive'
import { formatDateTime, formatDistance } from '../../lib/format'
import { CATEGORY_LABEL, type ApplicationStatus, type Recruitment } from '../../types'

interface Props {
  ondalId: string
  applied: Record<string, ApplicationStatus>
  onApplied: (recruitmentId: string, status: ApplicationStatus) => void
}

/** 내 조건에 맞는 주변 모집. 지원해도 신청한 분이 골라야 요청으로 온다. */
export function Recruitments({ ondalId, applied, onApplied }: Props) {
  const {
    data: posts,
    error,
    refresh,
  } = useLive(ondalId, (signal) => listRecruitments(ondalId, { signal }))

  return (
    <Screen title="온달 모집">
      <Notice>지원하면 신청한 분이 보고 골라요. 바로 정해지지 않아요.</Notice>
      {!posts && (error ? <RetryMessage text={error.message} onRetry={refresh} /> : <Loading />)}
      {posts?.length === 0 && (
        <p className="t-body break-keep py-10 text-center">지금은 조건에 맞는 모집이 없어요.</p>
      )}
      {posts?.map((post) => (
        <Post
          key={post.id}
          post={post}
          applied={applied[post.id] === 'applied'}
          refresh={refresh}
          onApplied={(status) => onApplied(post.id, status)}
        />
      ))}
    </Screen>
  )
}

interface PostProps {
  post: Recruitment
  applied: boolean
  refresh: () => Promise<unknown>
  onApplied: (status: ApplicationStatus) => void
}

function Post({ post, applied, refresh, onApplied }: PostProps) {
  const { run, pending, error } = useAction(refresh)

  const send = (action: 'apply' | 'withdraw') =>
    run(async () => {
      onApplied((await applyRecruitment(post.id, action)).status)
      await refresh()
    })

  return (
    <section className="t-body grid gap-2 break-keep rounded-card border border-line shadow-card bg-card p-5">
      <h2 className="t-title font-bold">{CATEGORY_LABEL[post.category]}</h2>
      <p>{formatDateTime(post.scheduled_at)}</p>
      <p>
        {post.duration_minutes}분 · {formatDistance(post.distance_km)}
      </p>
      {post.need_car && <p className="font-bold">차량 필요</p>}
      {post.need_wheelchair && <p className="font-bold">휠체어 도움 필요</p>}
      <p>지원한 온달 {post.application_count}명</p>
      <ErrorText text={error} />
      {applied ? (
        <>
          <Notice>지원했어요. 선택되면 요청에 나타나요.</Notice>
          <BigButton tone="plain" disabled={pending} onClick={() => send('withdraw')}>
            지원 취소하기
          </BigButton>
        </>
      ) : (
        <BigButton disabled={pending} onClick={() => send('apply')}>
          지원하기
        </BigButton>
      )}
    </section>
  )
}
