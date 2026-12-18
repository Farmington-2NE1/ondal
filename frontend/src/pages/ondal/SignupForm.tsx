import { useState, type FormEvent } from 'react'
import { resolveAddress } from '../../api/address'
import { register } from '../../api/auth'
import { useSession } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { CheckField } from '../../components/care/CheckField'
import { ConsentFields, EMPTY_CONSENT, hasRequiredConsent } from '../../components/care/ConsentFields'
import {
  AddressFields,
  BirthYearField,
  NoteField,
  parseBirthYear,
  SelectField,
  TextField,
  type AddressValue,
} from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import {
  CATEGORIES,
  CATEGORY_LABEL,
  type Category,
  type OndalType,
  type SignupRequired,
} from '../../types'
import { ActivityFields, checkConditions, EMPTY_CONDITIONS } from './ActivityFields'

const TYPES: { value: OndalType; label: string }[] = [
  { value: 'adult', label: '성인' },
  { value: 'university_student', label: '대학생' },
  { value: 'teenager', label: '청소년' },
  { value: 'active_senior', label: '활동 어르신' },
]
/** 청소년은 이 일만 할 수 있다. */
const TEENAGER_SKILLS: Category[] = ['device', 'housework', 'companion']

interface Props {
  signup: SignupRequired
  onBack: () => void
}

/** 온달 가입. 끝나면 로그인되어 온달 홈으로 간다. */
export function OndalSignupForm({ signup, onBack }: Props) {
  const { startSession } = useSession()
  const [name, setName] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [type, setType] = useState<OndalType>('adult')
  const [guardianConsent, setGuardianConsent] = useState(false)
  const [address, setAddress] = useState<AddressValue>({ dong: null, detail: '' })
  const [conditions, setConditions] = useState(EMPTY_CONDITIONS)
  const [skills, setSkills] = useState<Category[]>([])
  const [photoUrl, setPhotoUrl] = useState('')
  const [intro, setIntro] = useState('')
  const [consent, setConsent] = useState(EMPTY_CONSENT)
  const { run, pending, error } = useAction()

  const teenager = type === 'teenager'
  const allowed = teenager ? TEENAGER_SKILLS : CATEGORIES

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (!name.trim()) throw new Error('이름을 알려 주세요.')
      const birth_year = parseBirthYear(birthYear)
      if (!address.dong || !address.detail.trim()) throw new Error('사는 곳을 알려 주세요.')
      checkConditions(conditions)
      const chosen = skills.filter((skill) => allowed.includes(skill))
      if (chosen.length === 0) throw new Error('할 수 있는 일을 하나 이상 골라 주세요.')
      if (teenager && !guardianConsent) throw new Error('청소년은 보호자 동의가 필요해요.')
      if (!hasRequiredConsent(consent, true)) throw new Error('필수 항목에 동의해 주세요.')
      const { slots, ...rest } = conditions
      startSession(
        await register({
          signup_ticket: signup.signup_ticket,
          role: 'ondal',
          consent,
          profile: {
            name: name.trim(),
            birth_year,
            ondal_type: type,
            location: resolveAddress(address.dong, address.detail),
            ...rest,
            availability_slots: slots,
            photo_url: photoUrl.trim() || null,
            intro: intro.trim(),
            skills: chosen,
            guardian_consent: teenager && guardianConsent,
          },
        }),
      )
    })
  }

  return (
    <Screen title="온달 가입" onBack={onBack}>
      <form className="grid gap-6 break-keep" onSubmit={submit}>
        <TextField label="이름" maxLength={50} value={name} onChange={setName} />
        <BirthYearField value={birthYear} onChange={setBirthYear} />
        <SelectField
          label="어떤 분이세요?"
          options={TYPES}
          value={type}
          onChange={(value) => setType(value as OndalType)}
        />
        {teenager && (
          <>
            <p>청소년은 원격이나 주민센터에서 함께하는 활동만 할 수 있어요.</p>
            <CheckField checked={guardianConsent} onChange={setGuardianConsent}>
              (필수) 보호자가 동의했어요. 시연용 확인이에요.
            </CheckField>
          </>
        )}
        <AddressFields value={address} onChange={setAddress} />
        <ActivityFields value={conditions} onChange={setConditions} />
        <fieldset className="grid gap-1">
          <legend className="mb-2 font-bold">할 수 있는 일</legend>
          {allowed.map((category) => (
            <CheckField
              key={category}
              checked={skills.includes(category)}
              onChange={(checked) =>
                setSkills(checked ? [...skills, category] : skills.filter((s) => s !== category))
              }
            >
              {CATEGORY_LABEL[category]}
            </CheckField>
          ))}
        </fieldset>
        <TextField label="사진 주소 (선택)" type="url" value={photoUrl} onChange={setPhotoUrl} />
        <NoteField label="소개 (선택)" maxLength={200} value={intro} onChange={setIntro} />
        <ConsentFields value={consent} needsLocation onChange={setConsent} />
        <ErrorText text={error} />
        <BigButton type="submit" disabled={pending}>
          가입하기
        </BigButton>
      </form>
    </Screen>
  )
}
