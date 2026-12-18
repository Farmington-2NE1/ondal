import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { BigButton } from '../../components/BigButton'
import { CopyLink } from '../../components/CopyLink'

interface Props {
  joinToken: string
  joined: boolean
}

/** 첫 방문에서 도착한 뒤 어르신의 가입을 돕는다. */
export function JoinHelp({ joinToken, joined }: Props) {
  const [step, setStep] = useState<'closed' | 'link' | 'noPhone'>('closed')
  const path = `/join/${joinToken}`

  if (joined) {
    return (
      <section className="grid gap-3 rounded-2xl border-2 border-gray-300 p-5">
        <h2 className="text-2xl font-bold">✓ 어르신이 가입을 마쳤어요</h2>
        <p>사용법을 함께 살펴봐 주세요.</p>
        <ol className="grid list-decimal gap-2 pl-7">
          <li>‘말하기’를 누르고 필요한 도움을 말해요.</li>
          <li>내용을 보고 ‘맞아요’를 눌러요.</li>
          <li>마음에 드는 온달을 골라요.</li>
        </ol>
      </section>
    )
  }

  if (step === 'closed') {
    return <BigButton onClick={() => setStep('link')}>가입 도와주기</BigButton>
  }

  return (
    <section className="grid gap-4 rounded-2xl border-2 border-gray-300 p-5">
      <h2 className="text-2xl font-bold">가입 도와주기</h2>
      {step === 'link' ? (
        <>
          <p>어르신 휴대폰 카메라로 비춰 주세요. 번호 입력과 동의는 어르신이 직접 하셔야 해요.</p>
          <QRCodeSVG
            value={location.origin + path}
            title="어르신 가입 링크 QR"
            marginSize={4}
            className="mx-auto size-56"
          />
          <CopyLink path={path} label="가입 링크 복사하기" done="복사했어요. 어르신께 보내 주세요." />
          <a
            href={path}
            target="_blank"
            rel="noreferrer"
            className="grid min-h-16 place-items-center rounded-2xl border-2 border-gray-400 px-5 font-bold"
          >
            이 기기에서 열기
          </a>
          <BigButton tone="quiet" onClick={() => setStep('noPhone')}>
            어르신 휴대폰이 없어요
          </BigButton>
        </>
      ) : (
        <>
          <p>
            휴대폰이 없으면 주민센터에서 대리 등록을 할 수 있어요. 어르신께 신분증을 가지고
            주민센터에 들러 달라고 안내해 주세요.
          </p>
          <BigButton tone="quiet" onClick={() => setStep('link')}>
            가입 링크로 돌아가기
          </BigButton>
        </>
      )}
    </section>
  )
}
