import { getOndal } from '../../api/people'
import { BlockedList } from '../../components/BlockedList'
import { LogoutButton } from '../../components/LogoutButton'
import { Loading, RetryMessage } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { CATEGORY_LABEL, type User } from '../../types'

export function Profile({ user }: { user: User }) {
  const { data: ondal, failed, refresh } = useLive(() => getOndal(user.id))
  if (!ondal) {
    return failed ? <RetryMessage text="불러오지 못했어요." onRetry={refresh} /> : <Loading />
  }
  return (
    <Screen title="내 정보">
      <section className="grid gap-2 rounded-2xl border-2 border-gray-300 p-5 text-center">
        <h2>온달 지수</h2>
        <p className="text-5xl font-bold">{ondal.ondalIndex}</p>
        <p>
          {ondal.helpCount === 0
            ? '첫 활동을 시작해 보세요'
            : `${ondal.helpCount}번 활동 · 별점 ${ondal.ratingAvg.toFixed(1)}`}
        </p>
      </section>
      <p>{ondal.intro}</p>
      <p>
        <b>잘하는 일</b> {ondal.skills.map((skill) => CATEGORY_LABEL[skill]).join(', ')}
      </p>
      <p>
        <b>차량</b> {ondal.hasCar ? '있음' : '없음'}
      </p>
      <BlockedList side="ondal" userId={user.id} />
      <LogoutButton />
    </Screen>
  )
}
