import { useState, type FormEvent, type ReactNode } from 'react'
import { resolveAddress } from '../../api/address'
import { register } from '../../api/auth'
import { useSession } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { ConsentForm } from '../../components/ConsentForm'
import {
  AddressFields,
  BirthYearField,
  ChoiceField,
  parseBirthYear,
  PhoneField,
  SelectField,
  TextField,
  type AddressValue,
} from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useSpeak } from '../../hooks/useSpeak'
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition'
import { isPhone } from '../../lib/phone'
import { RELATIONS } from '../../lib/relations'

const STEPS = ['name', 'birth', 'address', 'disability', 'guardian', 'consent'] as const
type Step = (typeof STEPS)[number]

/** 어르신·장애인 직접 가입. 한 화면에 한 가지만 묻는다. */
export function ElderSignup({ ticket, onBack }: { ticket: string; onBack: () => void }) {
  const { startSession } = useSession()
  const [step, setStep] = useState<Step>('name')
  const [name, setName] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [address, setAddress] = useState<AddressValue>({ dong: null, detail: '' })
  const [disability, setDisability] = useState<boolean | null>(null)
  const [guardianPhone, setGuardianPhone] = useState('')
  const [relation, setRelation] = useState(RELATIONS[0])

  const index = STEPS.indexOf(step)
  const next = () => setStep(STEPS[index + 1])
  const back = () => (index === 0 ? onBack() : setStep(STEPS[index - 1]))

  switch (step) {
    case 'name':
      return (
        <Question
          key={step}
          title="이름이 무엇인가요?"
          check={() => {
            if (!name.trim()) throw new Error('이름을 알려 주세요.')
          }}
          onNext={next}
          onBack={back}
        >
          <TextField label="이름" maxLength={50} value={name} onChange={setName} />
          <SayButton onText={(text) => setName(text.replace(/\s/g, ''))} />
        </Question>
      )
    case 'birth':
      return (
        <Question
          key={step}
          title="몇 년에 태어나셨어요?"
          check={() => void parseBirthYear(birthYear)}
          onNext={next}
          onBack={back}
        >
          <BirthYearField value={birthYear} onChange={setBirthYear} />
          <SayButton onText={(text) => setBirthYear(text.replace(/\D/g, '').slice(0, 4))} />
        </Question>
      )
    case 'address':
      return (
        <Question
          key={step}
          title="어디에 사세요?"
          check={() => {
            if (!address.dong) throw new Error('사는 동을 골라 주세요.')
            if (!address.detail.trim()) throw new Error('나머지 주소를 알려 주세요.')
          }}
          onNext={next}
          onBack={back}
        >
          <AddressFields value={address} onChange={setAddress} />
          <SayButton onText={(detail) => setAddress((current) => ({ ...current, detail }))} />
        </Question>
      )
    case 'disability':
      return (
        <Question
          key={step}
          title="장애가 있으세요?"
          hint="답하지 않으셔도 돼요."
          onNext={next}
          onBack={back}
        >
          <ChoiceField
            label="꼭 맞는 도움을 드리려고 여쭤봐요."
            value={disability}
            options={[
              { value: true, label: '있어요' },
              { value: false, label: '없어요' },
              { value: null, label: '답하지 않을게요' },
            ]}
            onChange={setDisability}
          />
        </Question>
      )
    case 'guardian':
      return (
        <Question
          key={step}
          title="가족 연락처가 있으세요?"
          hint="없으면 비워 두고 다음을 눌러 주세요."
          check={() => {
            if (guardianPhone && !isPhone(guardianPhone)) {
              throw new Error('가족 휴대폰 번호 11자리를 확인해 주세요.')
            }
          }}
          onNext={next}
          onBack={back}
        >
          <PhoneField label="가족 휴대폰" value={guardianPhone} onChange={setGuardianPhone} />
          {guardianPhone && (
            <SelectField
              label="나와의 관계"
              value={relation}
              options={RELATIONS.map((value) => ({ value, label: value }))}
              onChange={setRelation}
            />
          )}
        </Question>
      )
    case 'consent':
      return (
        <ConsentForm
          role="elder"
          onBack={back}
          onSubmit={async (consent) => {
            if (!address.dong) throw new Error('사는 동을 골라 주세요.')
            startSession(
              await register({
                signup_ticket: ticket,
                role: 'elder',
                consent,
                profile: {
                  name: name.trim(),
                  birth_year: parseBirthYear(birthYear),
                  location: resolveAddress(address.dong, address.detail),
                  disability,
                  guardian_phone: guardianPhone || null,
                  relation: guardianPhone ? relation : null,
                },
              }),
            )
          }}
        />
      )
  }
}

interface QuestionProps {
  title: string
  hint?: string
  /** 잘못 적었으면 안내 문구를 담아 던진다 */
  check?: () => void
  onNext: () => void
  onBack: () => void
  children: ReactNode
}

function Question({ title, hint = '', check, onNext, onBack, children }: QuestionProps) {
  const [error, setError] = useState<string | null>(null)
  useSpeak(error ?? `${title} ${hint}`)

  function submit(event: FormEvent) {
    event.preventDefault()
    try {
      check?.()
      onNext()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : null)
    }
  }

  return (
    <Screen title={title} onBack={onBack}>
      {hint && <p>{hint}</p>}
      <form className="grid gap-5" onSubmit={submit}>
        <div
          className={`grid gap-5 rounded-2xl ${error ? 'outline-4 outline-offset-8 outline-red-700' : ''}`}
        >
          {children}
        </div>
        <ErrorText text={error} />
        <BigButton type="submit" className="min-h-20">
          다음
        </BigButton>
      </form>
    </Screen>
  )
}

/** 칸을 말로 채운다. 안 되면 직접 적는다. */
function SayButton({ onText }: { onText: (text: string) => void }) {
  const { start, stop, listening, transcript, problem } = useSpeechRecognition({ onFinish: onText })
  return (
    <>
      <BigButton tone="plain" onClick={listening ? stop : start}>
        {listening ? '다 말했어요' : '🎤 말로 하기'}
      </BigButton>
      <p aria-live="polite" className="text-xl empty:hidden">
        {listening
          ? transcript || '듣고 있어요'
          : problem === 'blocked'
            ? '마이크를 쓸 수 없어요. 직접 적어 주세요.'
            : problem === 'unheard'
              ? '잘 안 들렸어요. 다시 눌러 주세요.'
              : ''}
      </p>
    </>
  )
}
