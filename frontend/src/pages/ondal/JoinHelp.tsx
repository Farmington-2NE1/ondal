import { useState } from 'react'
import { createJoinToken } from '../../api/visit'
import { BigButton } from '../../components/BigButton'
import { CopyLink } from '../../components/CopyLink'
import { ErrorText } from '../../components/messages'
import { useAction } from '../../hooks/useAction'
import type { RequestDetail } from '../../types'

/** 첫 방문에서 도착한 뒤 어르신의 가입을 돕는다. 가입해도 활동은 따로 끝내야 한다. */
export function JoinHelp({ request: { id, senior } }: { request: RequestDetail }) {
  const [joinUrl, setJoinUrl] = useState<string | null>(null)
  const { run, pending, error } = useAction()

  const create = () =>
    run(async () => {
      setJoinUrl((await createJoinToken(id)).join_url)
    })

  if ('user_id' in senior && senior.user_id) {
    return (
      <p role="status" className="break-keep rounded-2xl border-2 border-gray-500 p-5 font-bold">
        ✓ 어르신이 가입을 마쳤어요. 사용법을 함께 살펴봐 주세요.
      </p>
    )
  }
  return (
    <section className="grid gap-4 break-keep rounded-2xl border-2 border-gray-500 p-5">
      <h2 className="font-bold">가입 도와주기</h2>
      <ErrorText text={error} />
      {joinUrl ? (
        <>
          <p>번호 입력과 동의는 어르신이 직접 하셔야 해요. 링크는 30분 동안 한 번만 쓸 수 있어요.</p>
          <a
            href={joinUrl}
            target="_blank"
            rel="noreferrer"
            className="grid min-h-16 place-items-center rounded-2xl border-2 border-gray-900 bg-gray-900 px-5 font-bold text-white"
          >
            이 기기에서 열기
          </a>
          <CopyLink
            label="가입 링크 복사하기"
            done="복사했어요. 어르신께 보내 주세요."
            getPath={() => joinUrl}
          />
          <BigButton tone="quiet" disabled={pending} onClick={create}>
            링크 새로 만들기
          </BigButton>
        </>
      ) : (
        <BigButton disabled={pending} onClick={create}>
          가입 링크 만들기
        </BigButton>
      )}
      <p>휴대폰이 없으시면 주민센터에서 대리 등록을 할 수 있다고 안내해 주세요.</p>
    </section>
  )
}
