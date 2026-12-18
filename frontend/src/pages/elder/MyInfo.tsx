import { useState } from 'react'
import { listFamilyConnections, updateFamilyConnection } from '../../api/people'
import { BigButton } from '../../components/BigButton'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { useLive } from '../../hooks/useLive'
import type { FamilyConnection, Senior } from '../../types'
import { EditInfo } from './EditInfo'
import { SeniorFacts } from './SeniorFacts'

interface Props {
  senior: Senior
  onChanged: () => void
  onBack: () => void
}

export function MyInfo({ senior, onChanged, onBack }: Props) {
  const [editing, setEditing] = useState(false)
  const { data, error, refresh } = useLive('family:approved', (signal) =>
    listFamilyConnections({ status: 'approved', signal }),
  )

  if (editing) {
    return (
      <EditInfo
        senior={senior}
        onBack={() => setEditing(false)}
        onDone={() => {
          setEditing(false)
          onChanged()
        }}
      />
    )
  }
  return (
    <Screen title="내 정보와 가족" onBack={onBack}>
      <SeniorFacts senior={senior} />
      <BigButton tone="plain" onClick={() => setEditing(true)}>
        고치기
      </BigButton>
      <h2 className="font-bold">연결된 가족</h2>
      {!data && error && <p>가족 목록을 불러오지 못했어요.</p>}
      {data?.length === 0 && <p>아직 없어요.</p>}
      {data?.map((connection) => (
        <Family key={connection.id} connection={connection} onChanged={refresh} />
      ))}
    </Screen>
  )
}

function Family({ connection, onChanged }: { connection: FamilyConnection; onChanged: () => void }) {
  const [asking, setAsking] = useState(false)
  const { run, pending, error } = useAction(onChanged)
  return (
    <section className="grid gap-3 rounded-2xl border-2 border-gray-400 p-5">
      <p className="font-bold">{connection.relation}</p>
      {asking ? (
        <>
          <p>연결을 끊으면 이 분은 내 정보를 볼 수 없어요.</p>
          <BigButton
            disabled={pending}
            onClick={() =>
              run(async () => {
                await updateFamilyConnection(connection.id, 'revoke')
                onChanged()
              })
            }
          >
            네, 끊을게요
          </BigButton>
          <BigButton tone="plain" disabled={pending} onClick={() => setAsking(false)}>
            아니요
          </BigButton>
        </>
      ) : (
        <BigButton tone="quiet" onClick={() => setAsking(true)}>
          연결 끊기
        </BigButton>
      )}
      <ErrorText text={error} />
    </section>
  )
}
