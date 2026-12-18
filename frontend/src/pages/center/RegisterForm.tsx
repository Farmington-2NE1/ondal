import { useState, type FormEvent } from 'react'
import { resolveAddress } from '../../api/address'
import { registerElder } from '../../api/center'
import { BigButton } from '../../components/BigButton'
import {
  AddressFields,
  BirthYearField,
  CheckField,
  parseBirthYear,
  PhoneField,
  SelectField,
  TextField,
  type AddressValue,
} from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { isPhone } from '../../lib/phone'
import { RELATIONS } from '../../lib/relations'
import type { SeniorCreated, SeniorCreateInput } from '../../types'

interface Props {
  onBack: () => void
  onDone: (result: SeniorCreated) => void
}

/** 센터에 찾아온 어르신을 담당자가 대신 등록한다. */
export function RegisterForm({ onBack, onDone }: Props) {
  const [idChecked, setIdChecked] = useState(false)
  const [name, setName] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [address, setAddress] = useState<AddressValue>({ dong: null, detail: '' })
  const [phone, setPhone] = useState('')
  const [familyName, setFamilyName] = useState('')
  const [familyPhone, setFamilyPhone] = useState('')
  const [relation, setRelation] = useState(RELATIONS[0])
  const { run, pending, error } = useAction()

  function readForm(): SeniorCreateInput {
    if (!idChecked) throw new Error('신분증으로 본인을 확인해 주세요.')
    if (!name.trim()) throw new Error('어르신 이름을 적어 주세요.')
    const birth_year = parseBirthYear(birthYear)
    if (!address.dong || !address.detail.trim()) {
      throw new Error('동을 고르고 나머지 주소를 적어 주세요.')
    }
    if (phone && !isPhone(phone)) throw new Error('어르신 휴대폰 번호 11자리를 확인해 주세요.')

    const hasFamily = familyName.trim() !== '' || familyPhone !== ''
    if (!phone && !hasFamily) {
      throw new Error('어르신 휴대폰이 없으면 가족·비상연락처를 꼭 적어 주세요.')
    }
    if (hasFamily && (!familyName.trim() || !isPhone(familyPhone))) {
      throw new Error('가족 이름과 휴대폰 번호 11자리를 확인해 주세요.')
    }
    return {
      name: name.trim(),
      birth_year,
      phone: phone || null,
      location: resolveAddress(address.dong, address.detail),
      emergency_contact: hasFamily
        ? { name: familyName.trim(), phone: familyPhone, relation }
        : null,
      id_checked: idChecked,
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => onDone(await registerElder(readForm())))
  }

  return (
    <Screen title="어르신 대리 등록" onBack={onBack}>
      <form className="grid gap-5" onSubmit={submit}>
        <CheckField checked={idChecked} onChange={setIdChecked}>
          신분증으로 본인을 확인했어요
        </CheckField>
        <TextField label="어르신 이름" maxLength={50} value={name} onChange={setName} />
        <BirthYearField value={birthYear} onChange={setBirthYear} />
        <AddressFields value={address} onChange={setAddress} />
        <PhoneField label="어르신 휴대폰 (없으면 비워 두세요)" value={phone} onChange={setPhone} />
        <section className="grid gap-5 border-t-2 border-gray-300 pt-5">
          <h2 className="font-bold">가족·비상연락처</h2>
          <p className="text-xl">어르신 휴대폰이 없으면 꼭 적어 주세요.</p>
          <TextField label="가족 이름" maxLength={50} value={familyName} onChange={setFamilyName} />
          <SelectField
            label="관계"
            value={relation}
            options={RELATIONS.map((value) => ({ value, label: value }))}
            onChange={setRelation}
          />
          <PhoneField label="가족 휴대폰" value={familyPhone} onChange={setFamilyPhone} />
        </section>
        <ErrorText text={error} />
        <BigButton type="submit" className="min-h-20" disabled={pending}>
          등록하기
        </BigButton>
      </form>
    </Screen>
  )
}
