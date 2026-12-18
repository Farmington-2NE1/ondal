import { useState, type FormEvent } from 'react'
import { createRequest, emptyDraft } from '../../api/requests'
import { BigButton } from '../BigButton'
import { CategoryPicker } from '../CategoryPicker'
import { ErrorText } from '../messages'
import { Screen } from '../Screen'
import { useAction } from '../../hooks/useAction'
import { formatDateTime } from '../../lib/format'
import type { Category, Elder, Requester } from '../../types'

const FIELD = 'min-h-16 w-full rounded-2xl border-2 border-gray-400 px-4'

interface Props {
  elder: Elder
  requestedBy: Requester
  onClose: () => void
}

/** 대리 신청. 저장하면 ElderCare가 온달 고르기로 넘긴다. */
export function ProxyRequestForm({ elder, requestedBy, onClose }: Props) {
  const [category, setCategory] = useState<Category>()
  const [when, setWhen] = useState('')
  const [where, setWhere] = useState('')
  const [needsCar, setNeedsCar] = useState(false)
  const [note, setNote] = useState('')
  const { run, pending, error } = useAction()

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (!category) throw new Error('어떤 도움이 필요한지 골라 주세요.')
      const draft = emptyDraft(elder, category)
      if (when) {
        draft.when = formatDateTime(when)
        // datetime-local 값에는 시간대를 붙여 보낸다.
        draft.scheduledAt = `${when}:00+09:00`
      }
      if (where.trim()) {
        draft.where = where.trim()
        draft.atHome = false
      }
      draft.needsCar ||= needsCar
      draft.note = note.trim()
      await createRequest(elder.id, requestedBy, draft)
      onClose()
    })
  }

  return (
    <Screen title="대신 신청하기" onBack={onClose}>
      <form className="grid gap-5" onSubmit={submit}>
        <p>{elder.name} 어르신께 필요한 도움을 골라 주세요.</p>
        <CategoryPicker value={category} onPick={setCategory} />
        <label className="grid gap-2">
          언제 (비워 두면 되도록 빨리)
          <input
            type="datetime-local"
            className={FIELD}
            value={when}
            onChange={(event) => setWhen(event.target.value)}
          />
        </label>
        <label className="grid gap-2">
          어디서 (비워 두면 어르신 댁)
          <input
            className={FIELD}
            placeholder="예: 행운의원"
            value={where}
            onChange={(event) => setWhere(event.target.value)}
          />
        </label>
        <label className="flex min-h-12 items-center gap-4">
          <input
            type="checkbox"
            className="size-8"
            checked={needsCar}
            onChange={(event) => setNeedsCar(event.target.checked)}
          />
          차량이 필요해요
        </label>
        <label className="grid gap-2">
          온달에게 전할 말 (선택)
          <textarea
            rows={3}
            maxLength={200}
            className={`${FIELD} py-4`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <ErrorText text={error} />
        <BigButton type="submit" disabled={pending}>
          온달 찾기
        </BigButton>
      </form>
    </Screen>
  )
}
