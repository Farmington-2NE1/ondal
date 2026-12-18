import { useRef } from 'react'
import { getElder } from '../../api/people'
import { getActiveRequest, getRequest, getRequestStatus } from '../../api/requests'
import { useLive } from '../../hooks/useLive'
import type { RequestDetail, RequestStatus, Senior } from '../../types'

export interface SeniorRequest {
  senior: Senior
  /** 진행 중인 요청 */
  active: RequestDetail | null
  /** 시간 경고. 못 읽어도 화면은 보여 준다. */
  status: RequestStatus | null
  /** 골랐던 온달이 거절했거나 답이 없어 다시 골라야 하는지 */
  lost_ondal: boolean
  /** 이 탭에서 보던 요청이 방금 끝났거나 취소됐으면 그 요청 */
  closed: RequestDetail | null
}

/** 어르신 한 분의 지금 요청을 2초마다 읽는다. 본인, 보호자, 주민센터가 함께 쓴다. */
export function useSeniorRequest(senior_id: string) {
  // 끝난 요청은 active-request에서 사라지므로 보던 요청의 id를 기억해 두었다가 결과를 알린다.
  const storageKey = `ondal.watching.${senior_id}`
  const chosenRef = useRef(new Set<string>())

  const live = useLive<SeniorRequest>(`senior-request:${senior_id}`, async (signal) => {
    const [senior, active] = await Promise.all([
      getElder(senior_id, { signal }),
      getActiveRequest(senior_id, { signal }),
    ])
    if (active) {
      sessionStorage.setItem(storageKey, active.id)
      if (active.ondal_id) chosenRef.current.add(active.id)
      const status = await getRequestStatus(active.id, { signal }).catch(() => null)
      const lost_ondal =
        !active.ondal_id && (chosenRef.current.has(active.id) || !!status?.timeout_warning)
      return { senior, active, status, lost_ondal, closed: null }
    }
    const watching = sessionStorage.getItem(storageKey)
    const closed = watching ? await getRequest(watching, { signal }).catch(() => null) : null
    return { senior, active: null, status: null, lost_ondal: false, closed }
  })

  /** 끝난 요청을 확인했다. 다시 보여 주지 않는다. */
  function dismissClosed() {
    sessionStorage.removeItem(storageKey)
    void live.refresh()
  }

  return { ...live, dismissClosed }
}
