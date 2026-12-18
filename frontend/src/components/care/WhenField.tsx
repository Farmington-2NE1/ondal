import { TextField } from '../fields'

interface Props {
  value: string
  onChange: (value: string) => void
}

/** 날짜와 시각. 이 입력 칸은 기본 너비가 넓어 좁은 화면에서 넘치므로 칸과 글자를 줄인다. */
export function WhenField(props: Props) {
  return (
    <div className="[&_input]:text-xl [&>label]:grid-cols-1">
      <TextField label="언제" type="datetime-local" {...props} />
    </div>
  )
}
