import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { resolveAddress } from '../../api/address'
import { applyVisit } from '../../api/visit'
import { BigButton } from '../../components/BigButton'
import { CheckField } from '../../components/care/CheckField'
import { DURATIONS, RELATIONS, toScheduledAt } from '../../components/care/shared'
import { WhenField } from '../../components/care/WhenField'
import { CategoryPicker } from '../../components/CategoryPicker'
import {
  AddressFields,
  NoteField,
  PhoneField,
  SelectField,
  TextField,
  type AddressValue,
} from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Notice } from '../../components/Notice'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { isPhone } from '../../lib/phone'
import type { Category } from '../../types'

/** 첫 방문 도움 신청. 로그인 없이 연다. */
export function VisitApplyPage() {
  const navigate = useNavigate()
  const [elderName, setElderName] = useState('')
  const [elderPhone, setElderPhone] = useState('')
  const [address, setAddress] = useState<AddressValue>({ dong: null, detail: '' })
  const [when, setWhen] = useState('')
  const [duration, setDuration] = useState('60')
  const [extra, setExtra] = useState<Category | null>(null)
  const [notes, setNotes] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [relation, setRelation] = useState('이웃')
  const [agreed, setAgreed] = useState(false)
  const { run, pending, error } = useAction()

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (!elderName.trim()) throw new Error('어르신 이름을 알려 주세요.')
      if (!address.dong || !address.detail.trim()) throw new Error('어르신 댁 주소를 알려 주세요.')
      if (elderPhone && !isPhone(elderPhone)) {
        throw new Error('어르신 휴대폰 번호 11자리를 확인해 주세요.')
      }
      const scheduled_at = toScheduledAt(when)
      if (!name.trim()) throw new Error('신청하는 분의 이름을 알려 주세요.')
      if (!isPhone(phone)) throw new Error('신청하는 분의 휴대폰 번호 11자리를 확인해 주세요.')
      if (!agreed) throw new Error('개인정보 안내를 확인해 주세요.')
      const visit = await applyVisit({
        applicant: { name: name.trim(), phone, relation },
        senior: {
          name: elderName.trim(),
          phone: elderPhone || null,
          location: resolveAddress(address.dong, address.detail),
        },
        scheduled_at,
        duration_minutes: Number(duration),
        extra_category: extra,
        notes: notes.trim(),
      })
      await navigate(`/visit/${encodeURIComponent(visit.manage_token)}`, { replace: true })
    })
  }

  return (
    <Screen title="첫 방문 도움 신청" onBack={() => navigate('/')}>
      <Notice>
        온달이 어르신 댁에 찾아가 가입과 사용법을 도와드려요. 로그인하지 않아도 신청할 수 있어요.
      </Notice>
      <form className="grid grid-cols-1 gap-8 break-keep" onSubmit={submit}>
        <section className="grid grid-cols-1 gap-5">
          <h2 className="t-btn font-bold">어르신</h2>
          <TextField
            label="어르신 이름"
            maxLength={50}
            value={elderName}
            onChange={setElderName}
          />
          <AddressFields value={address} onChange={setAddress} />
          <PhoneField
            label="어르신 휴대폰 (없으면 비워 두세요)"
            value={elderPhone}
            onChange={setElderPhone}
          />
        </section>
        <section className="grid grid-cols-1 gap-5">
          <h2 className="t-btn font-bold">방문</h2>
          <WhenField value={when} onChange={setWhen} />
          <SelectField label="얼마나" options={DURATIONS} value={duration} onChange={setDuration} />
          <div className="grid gap-2">
            <p className="t-body font-bold">함께 부탁할 일 (선택)</p>
            <CategoryPicker
              value={extra}
              exclude="first_visit"
              onPick={(category) => setExtra(category === extra ? null : category)}
            />
          </div>
          <NoteField
            label="온달에게 전할 말 (선택)"
            maxLength={1000}
            value={notes}
            onChange={setNotes}
          />
        </section>
        <section className="grid grid-cols-1 gap-5">
          <h2 className="t-btn font-bold">신청하는 분</h2>
          <TextField label="이름" maxLength={50} value={name} onChange={setName} />
          <SelectField
            label="어르신과의 관계"
            options={RELATIONS}
            value={relation}
            onChange={setRelation}
          />
          <PhoneField label="내 휴대폰" value={phone} onChange={setPhone} />
        </section>
        <div className="grid grid-cols-1 gap-4">
          <CheckField checked={agreed} onChange={setAgreed}>
            (필수) 방문 도움을 연결하려고 어르신과 나의 이름·연락처·주소를 모으는 것을 확인했어요.
            어르신께도 말씀드렸어요.
          </CheckField>
          <ErrorText text={error} />
          <BigButton type="submit" disabled={pending}>
            온달 찾기
          </BigButton>
        </div>
      </form>
    </Screen>
  )
}
