import { useId } from 'react'
import { Icon } from './Icon.jsx'

export default function SectionTabs({
  items,
  value,
  onChange,
  label,
  children,
}) {
  const id = useId()
  const move = (event, index) => {
    let next
    if (event.key === 'ArrowRight') next = (index + 1) % items.length
    if (event.key === 'ArrowLeft')
      next = (index + items.length - 1) % items.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = items.length - 1
    if (next === undefined) return
    event.preventDefault()
    onChange(items[next].id)
    event.currentTarget.parentElement
      .querySelectorAll('[role="tab"]')
      [next]?.focus()
  }
  return (
    <>
      <div className="section-navigation">
        <label className="section-select">
          <span className="field-label">{label}</span>
          <select
            className="field"
            aria-label={label}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          >
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <div role="tablist" aria-label={label} className="section-tabs">
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`${id}-${item.id}`}
              aria-selected={value === item.id}
              aria-controls={`${id}-panel`}
              tabIndex={value === item.id ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={(event) => move(event, index)}
            >
              {item.icon && (
                <Icon name={item.icon} className="h-4 w-4 shrink-0" />
              )}
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-label={items.find((item) => item.id === value)?.label}
        tabIndex={0}
        className="section-content"
      >
        {children}
      </div>
    </>
  )
}
