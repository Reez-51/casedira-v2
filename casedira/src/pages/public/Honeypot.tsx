/**
 * The `website` field of the public forms: "a honeypot: hide it from people and leave it empty;
 * anything in it is refused". Off-screen, out of the tab order and hidden from screen readers, so
 * only a program that fills in every field will write in it.
 */
export default function Honeypot({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
      <label>
        Website
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    </div>
  )
}
