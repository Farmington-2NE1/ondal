import type { Category } from '../types'

/**
 * AI 요청서 작성을 흉내 내는 규칙 기반 파서.
 * 실제 서비스에서는 서버의 언어 모델이 이 일을 대신한다.
 */

const DATE =
  /오늘|내일|모레|글피|주말|(?:이번\s*주|다음\s*주)(?:\s*[월화수목금토일]요일)?|[월화수목금토일]요일|\d{1,2}월\s*\d{1,2}일|지금|당장/
const HOUR = '(?:\\d{1,2}|열한|열두|다섯|여섯|일곱|여덟|아홉|열|한|두|세|네)'
const PART = '(?:새벽|아침|오전|점심|낮|오후|저녁|밤)'
// "세 시간"은 시각이 아니라 길이이므로 제외한다.
const CLOCK = new RegExp(`(?:${PART}\\s*)?${HOUR}\\s*시(?!간|장)(?:\\s*(?:반|\\d{1,2}\\s*분))?`)
const PART_ONLY = /새벽|아침|오전|점심|오후|저녁/

// 조사나 띄어쓰기로 끝나는 장소만 인정해 "스마트폰"의 "마트" 같은 오인식을 막는다.
const PLACE =
  /(?:(?:[가-힣A-Za-z0-9]+구|[가-힣]+동)\s+)?[가-힣A-Za-z0-9]*(?:병원|의원|치과|약국|마트|시장|은행|주민센터|구청|복지관|공원|우체국|미용실|경로당)(?=에|으로|로|까지|이|가|을|를|은|는|좀|[\s.,?!]|$)/

const CAR = /차로|태워|자동차|차량|휠체어/

// 위에서부터 먼저 맞는 분류를 쓴다.
const CATEGORY_RULES: [Category, RegExp][] = [
  ['device', /휴대폰|휴대전화|핸드폰|스마트폰|전화기|카톡|카카오톡|문자|키오스크|컴퓨터|텔레비전|티비/],
  ['hospital', /병원|의원|치과|진료|검진|주사/],
  ['office', /주민센터|동사무소|구청|서류|등본/],
  ['housework', /전구|형광등|청소|분리수거|쓰레기|정리|치워|설거지|빨래/],
  ['shopping', /장보|장\s*(?:을|좀)?\s*(?:좀\s*)?(?:보|봐)|마트|시장|약국|은행|우체국|사다|사\s*와|심부름/],
  ['ride', CAR],
  ['companion', /산책|말벗|이야기|얘기|심심|외로|공원/],
]

export interface ParsedTranscript {
  category: Category | null
  when: string | null
  place: string | null
  needsCar: boolean
}

export function parseTranscript(transcript: string): ParsedTranscript {
  const when: string[] = []
  let rest = transcript
  const date = rest.match(DATE)
  if (date) {
    when.push(date[0])
    rest = rest.replace(date[0], ' ')
  }
  const clock = rest.match(CLOCK) ?? rest.match(PART_ONLY)
  if (clock) {
    when.push(clock[0])
    rest = rest.replace(clock[0], ' ')
  }
  return {
    category: CATEGORY_RULES.find(([, pattern]) => pattern.test(transcript))?.[0] ?? null,
    when: when.length ? when.join(' ').replace(/\s+/g, ' ') : null,
    place: rest.match(PLACE)?.[0].trim() ?? null,
    needsCar: CAR.test(transcript),
  }
}
