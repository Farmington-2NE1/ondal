import { formatPhone } from '../../lib/phone'
import type { Senior } from '../../types'

/** 저장된 어르신 정보 */
export function SeniorFacts({ senior }: { senior: Senior }) {
  const { name, birth_year, contact_phone, location, emergency_contact } = senior
  const rows = [
    ['이름', name],
    ['태어난 해', birth_year && `${birth_year}년`],
    ['사시는 곳', location.address],
    ['휴대폰', contact_phone && formatPhone(contact_phone)],
    [
      '가족·비상연락처',
      emergency_contact && `${emergency_contact.name} (${emergency_contact.relation})`,
    ],
  ]
  return (
    <dl className="grid gap-4 rounded-2xl border-2 border-gray-400 p-5">
      {rows.map(
        ([label, value]) =>
          value && (
            <div key={label}>
              <dt className="text-xl text-gray-700">{label}</dt>
              <dd className="font-bold">{value}</dd>
            </div>
          ),
      )}
    </dl>
  )
}
