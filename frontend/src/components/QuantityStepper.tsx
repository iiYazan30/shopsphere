import type { ComponentProps } from 'react'

type StepperProps = {
  title?: string
  current: number
  max: number
  onStep: (delta: number) => void
  input: ComponentProps<'input'>
}

export function QuantityStepper({ title, current, max, onStep, input }: StepperProps) {
  const suffix = title ? ` for ${title}` : ''
  return <div className="quantity-stepper">
    <button className="stepper-button" type="button" aria-label={`Decrease quantity${suffix}`}
      disabled={input.disabled || current <= 1} onClick={() => onStep(-1)}>
      <span className="icon-minus" aria-hidden />
    </button>
    <input className="field quantity-field" type="number" min={1} max={Math.max(1, max)}
      aria-label={title ? `Quantity${suffix}` : undefined} {...input} />
    <button className="stepper-button" type="button" aria-label={`Increase quantity${suffix}`}
      disabled={input.disabled || current >= max} onClick={() => onStep(1)}>
      <span className="icon-add" aria-hidden />
    </button>
  </div>
}
