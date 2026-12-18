import type {
  DashboardOverview,
  Metrics,
  Senior,
  SeniorCreated,
  SeniorCreateInput,
} from '../types'
import { callApi, toQuery, type CallOptions } from './client'
import type { PageOptions } from './requests'

/** CENTER-SENIORS */
export function listRegisteredElders(
  centerId: string,
  { limit, cursor, ...options }: PageOptions = {},
): Promise<Senior[]> {
  const query = toQuery({ limit, cursor })
  return callApi(`/centers/${encodeURIComponent(centerId)}/seniors${query}`, options)
}

/** SENIOR-CREATE */
export function registerElder(input: SeniorCreateInput): Promise<SeniorCreated> {
  return callApi('/seniors', { method: 'POST', body: input })
}

/** DASHBOARD */
export function listDongStats(
  { dong_code, ...options }: CallOptions & { dong_code?: string } = {},
): Promise<DashboardOverview> {
  return callApi(`/dashboard/overview${toQuery({ dong_code })}`, options)
}

/** DASHBOARD-KPI */
export function getMetrics(
  { from, to, ...options }: CallOptions & { from?: string; to?: string } = {},
): Promise<Metrics> {
  return callApi(`/dashboard/kpi${toQuery({ from, to })}`, options)
}
