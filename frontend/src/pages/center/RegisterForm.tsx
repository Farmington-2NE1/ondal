import { useState, type FormEvent } from 'react'
import { DuplicateError, registerElder, type RegisterResult } from '../../api/center'
import { BigButton } from '../../components/BigButton'
import {
  AddressFields,
  BirthYearField,
  parseBirthYear,
  PhoneField,
  SelectField,
  TextField,
} from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { RELATIONS } from '../../lib/relations'

interface Props {
  centerId: string
  onBack: () => void
  onDone: (result: RegisterResult) => void
}

export function RegisterForm({ centerId, onBack, onDone }: Props) {
  const [idChecked, setIdChecked] = useState(false)
  const [name, setName] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [address, setAddress] = useState({ dong: '', detail: '' })
  const [phone, setPhone] = useState('')
  const [familyName, setFamilyName] = useState('')
  const [relation, setRelation] = useState(RELATIONS[0])
  const [familyPhone, setFamilyPhone] = useState('')
  const [duplicate, setDuplicate] = useState(false)
  const { run, pending, error } = useAction()

  function submit(event: FormEvent) {
    event.preventDefault()
    setDuplicate(false)
    void run(async () => {
      const year = parseBirthYear(birthYear)
      const hasFamily = familyName.trim() !== '' || familyPhone !== ''
      if (hasFamily && !familyName.trim()) throw new Error('가족 이름을 적어 주세요.')
      try {
        const result = await registerElder(centerId, {
          name: name.trim(),
          birthYear: year,
          dong: address.dong,
          addressDetail: address.detail.trim(),
          phone,
          emergency: hasFamily ? { name: familyName.trim(), relation, phone: familyPhone } : null,
        })
        onDone(result)
      } catch (cause) {
        setDuplicate(cause instanceof DuplicateError)
        throw cause
      }
    })
  }

  const filled =
    idChecked && name.trim() && birthYear.length === 4 && address.dong && address.detail.trim()

  return (
    <Screen title="어르신 대리 등록" onBack={onBack}>
      <form className="grid gap-5" onSubmit={submit}>
        <label className="flex items-center gap-4 rounded-2xl border-2 border-gray-300 p-5">
          <input
            type="checkbox"
            className="size-8 shrink-0"
            checked={idChecked}
            onChange={(event) => setIdChecked(event.target.checked)}
          />
          신분증으로 본인을 확인했어요
        </label>
        <TextField label="어르신 이름" value={name} onChange={setName} />
        <BirthYearField value={birthYear} onChange={setBirthYear} />
        <AddressFields value={address} onChange={setAddress} />
        <PhoneField label="어르신 휴대폰 (없으면 비워 두세요)" value={phone} onChange={setPhone} />

        <section className="grid gap-5 border-t-2 border-gray-200 pt-5">
          <h2 className="font-bold">가족·비상연락처</h2>
          <p className="text-gray-600">
            어르신 휴대폰이 없으면 꼭 적어 주세요. 이 번호로 가족 연결 링크를 보내요.
          </p>
          <TextField label="가족 이름" value={familyName} onChange={setFamilyName} />
          <SelectField label="관계" options={RELATIONS} value={relation} onChange={setRelation} />
          <PhoneField label="가족 휴대폰" value={familyPhone} onChange={setFamilyPhone} />
        </section>

        <ErrorText text={error} />
        {duplicate && (
          <BigButton tone="plain" onClick={onBack}>
            등록한 어르신 목록 보기
          </BigButton>
        )}
        <BigButton type="submit" disabled={pending || !filled}>
          등록하기
        </BigButton>
      </form>
    </Screen>
  )
}
