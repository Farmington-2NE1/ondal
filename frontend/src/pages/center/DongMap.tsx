import type { DashboardOverview, Dong, DongStat } from '../../types'

const WIDTH = 360
const HEIGHT = 300
const PADDING = 44

interface Props {
  stats: DongStat[]
  /** 동의 대표 위치 */
  dongs: Dong[]
  facilities: DashboardOverview['facilities']
  selected: string | null
  onSelect: (dong_code: string) => void
}

/** 동과 복지시설의 위치만 그린 약도. 바깥 지도 서비스를 쓰지 않는다. */
export function DongMap({ stats, dongs, facilities, selected, onSelect }: Props) {
  const places = stats.flatMap((stat) => {
    const dong = dongs.find(({ code }) => code === stat.dong_code)
    return dong ? [{ ...stat, lat: dong.lat, lng: dong.lng }] : []
  })
  if (places.length === 0) return null
  const toPoint = projector([...places, ...facilities])

  return (
    <figure className="grid gap-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="동네와 복지시설 약도. 같은 내용이 아래 목록에 있어요."
        className="w-full rounded-2xl bg-gray-100"
      >
        {places.map((place) => {
          const { x, y } = toPoint(place)
          const active = place.dong_code === selected
          return (
            <g
              key={place.dong_code}
              className="cursor-pointer"
              onClick={() => onSelect(place.dong_code)}
            >
              <title>
                {`${place.name}: 고령 1인가구 ${place.households}, 요청 ${place.requests}건`}
              </title>
              <circle cx={x} cy={y} r={26} fill="transparent" />
              <circle
                cx={x}
                cy={y}
                r={active ? 15 : 12}
                className={`stroke-2 ${place.underserved ? 'fill-orange-700' : 'fill-gray-500'} ${active ? 'stroke-gray-900' : 'stroke-white'}`}
              />
              <text
                x={x}
                y={y - 20}
                textAnchor="middle"
                className={`fill-gray-900 stroke-gray-100 stroke-4 text-base [paint-order:stroke] ${place.underserved || active ? 'font-bold' : ''}`}
              >
                {place.underserved && '⚠ '}
                {place.name}
              </text>
            </g>
          )
        })}
        {facilities.map((facility) => {
          const { x, y } = toPoint(facility)
          return (
            <rect
              key={facility.id}
              x={x - 6}
              y={y - 6}
              width={12}
              height={12}
              className="fill-blue-700 stroke-white stroke-2"
            >
              <title>{facility.name}</title>
            </rect>
          )
        })}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 text-lg">
        <span>
          <span className="text-orange-700">●</span> 먼저 살필 동네
        </span>
        <span>
          <span className="text-gray-500">●</span> 다른 동네
        </span>
        <span>
          <span className="text-blue-700">■</span> 복지시설
        </span>
      </figcaption>
    </figure>
  )
}

interface Coordinate {
  lat: number
  lng: number
}

/** 모든 곳이 들어가도록 맞춘다. 가로와 세로는 같은 비율로 줄인다. */
function projector(points: Coordinate[]): (point: Coordinate) => { x: number; y: number } {
  const lats = points.map(({ lat }) => lat)
  const lngs = points.map(({ lng }) => lng)
  const middle = {
    lat: (Math.min(...lats) + Math.max(...lats)) / 2,
    lng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
  }
  // 경도 1도는 위도가 높을수록 짧다.
  const shrink = Math.cos((middle.lat * Math.PI) / 180)
  const spanX = Math.max((Math.max(...lngs) - Math.min(...lngs)) * shrink, 0.001)
  const spanY = Math.max(Math.max(...lats) - Math.min(...lats), 0.001)
  const scale = Math.min((WIDTH - PADDING * 2) / spanX, (HEIGHT - PADDING * 2) / spanY)
  return ({ lat, lng }) => ({
    x: WIDTH / 2 + (lng - middle.lng) * shrink * scale,
    y: HEIGHT / 2 - (lat - middle.lat) * scale,
  })
}
