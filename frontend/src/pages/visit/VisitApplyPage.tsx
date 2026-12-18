import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { applyVisit } from '../../api/visit'
import { useSession } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { CategoryPicker } from '../../components/CategoryPicker'
import {
  AddressFields,
  NoteField,
  PhoneField,
  SelectField,
  TextField,
} from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { formatDateTime } from '../../lib/format'
import { RELATIONS } from '../../lib/relations'
import type { Category } from '../../types'

/**
 * 첫 방문 도움 신청. 로그인 없이 연다.
 * 주민센터가 사각지대 동네에서 넘어오면 ?dong= 으로 동을 미리 채운다.
 */
export function VisitApplyPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user } = useSession()
  const center = user?.role === 'center' ? user : null

  const [name, setName] = useState(center?.name ?? '')
  const [phone, setPhone] = useState(center?.phone ?? '')
  const [relation, setRelation] = useState(center ? '주민센터' : RELATIONS[0])
  const [elderName, setElderName] = useState('')
  const [elderPhone, setElderPhone] = useState('')
  const [address, setAddress] = useState({ dong: params.get('dong') ?? '', detail: '' })
  const [when, setWhen] = useState('')
  const [extra, setExtra] = useState<Category | null>(null)
  const [note, setNote] = useState('')
  const { run, pending, error } = useAction()

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      const token = await applyVisit({
        applicant: { name: name.trim(), relation, phone },
        elderName: elderName.trim(),
        elderPhone,
        dong: address.dong,
        addressDetail: address.detail.trim(),
        when: when && formatDateTime(when),
        extraCategory: extra,
        note: note.trim(),
      })
      await navigate(`/visit/${token}`, { replace: true })
    })
  }

  const filled = name.trim() && phone && elderName.trim() && address.dong && address.detail.trim()

  return (
    <Screen title="첫 방문 도움 신청" onBack={() => navigate('/')}>
      <p>
        온달이 어르신 댁에 찾아가 가입과 사용법을 도와드려요. 로그인하지 않아도 신청할 수 있어요.
      </p>
      <form className="grid gap-8" onSubmit={submit}>
        <section className="grid gap-5">
          <h2 className="text-2xl font-bold">어르신</h2>
          <TextField label="어르신 이름" value={elderName} onChange={setElderName} />
          <AddressFields value={address} onChange={setAddress} />
          <PhoneField
            label="어르신 휴대폰 (없으면 비워 두세요)"
            value={elderPhone}
            onChange={setElderPhone}
          />
        </section>
        <section className="grid gap-5">
          <h2 className="text-2xl font-bold">방문</h2>
          <TextField
            label="언제 (비워 두면 되도록 빨리)"
            type="datetime-local"
            value={when}
            onChange={setWhen}
          />
          <div className="grid gap-2">
            <p>함께 부탁할 일 (선택)</p>
            <CategoryPicker
              value={extra ?? undefined}
              exclude="firstVisit"
              onPick={(category) => setExtra(category === extra ? null : category)}
            />
          </div>
          <NoteField label="온달에게 전할 말 (선택)" value={note} onChange={setNote} />
        </section>
        <section className="grid gap-5">
          <h2 className="text-2xl font-bold">신청하는 분</h2>
          <TextField label="이름" value={name} onChange={setName} />
          <SelectField
            label="어르신과의 관계"
            options={RELATIONS}
            value={relation}
            onChange={setRelation}
          />
          <PhoneField label="내 휴대폰" value={phone} onChange={setPhone} />
        </section>
        <div className="grid gap-4">
          <ErrorText text={error} />
          <BigButton type="submit" disabled={pending || !filled}>
            온달 찾기
          </BigButton>
        </div>
      </form>
    </Screen>
  )
}
