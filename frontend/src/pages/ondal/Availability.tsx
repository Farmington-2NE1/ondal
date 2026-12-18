import { useState, type FormEvent } from 'react'
import { saveAvailability } from '../../api/people'
import { BigButton } from '../../components/BigButton'
import { CheckField } from '../../components/care/CheckField'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import type { Ondal } from '../../types'
import { ActivityFields, checkConditions, EMPTY_CONDITIONS } from './ActivityFields'

interface Props {
  ondal: Ondal
  refresh: () => Promise<unknown>
  onBack: () => void
}

/** 저장하면 지역과 시간이 통째로 바뀐다. 프로필 응답에 기존 값이 없어 처음부터 고른다. */
export function Availability({ ondal, refresh, onBack }: Props) {
  const [active, setActive] = useState(ondal.active)
  const [conditions, setConditions] = useState({
    ...EMPTY_CONDITIONS,
    has_car: ondal.has_car,
    wheelchair_capable: ondal.wheelchair_capable,
  })
  const [saved, setSaved] = useState<string | null>(null)
  const { run, pending, error } = useAction()

  function submit(event: FormEvent) {
    event.preventDefault()
    setSaved(null)
    void run(async () => {
      checkConditions(conditions)
      const { conflicts } = await saveAvailability(ondal.id, { active, ...conditions })
      setSaved(
        conflicts.length > 0
          ? '저장했어요. 이미 맡은 요청과 맞지 않는 시간이 있으니 확인해 주세요.'
          : '저장했어요.',
      )
      await refresh()
    })
  }

  return (
    <Screen title="활동 시간·지역" onBack={onBack}>
      <form className="grid gap-6 break-keep" onSubmit={submit}>
        <p className="font-bold text-amber-800">
          지금 저장된 시간과 지역은 여기에 보이지 않아요. 저장하면 새로 고른 내용으로 모두 바뀌어요.
        </p>
        <CheckField checked={active} onChange={setActive}>
          요청을 받을게요
        </CheckField>
        <ActivityFields value={conditions} onChange={setConditions} />
        <ErrorText text={error} />
        {saved && (
          <p role="status" className="font-bold">
            {saved}
          </p>
        )}
        <BigButton type="submit" disabled={pending}>
          저장하기
        </BigButton>
      </form>
    </Screen>
  )
}
