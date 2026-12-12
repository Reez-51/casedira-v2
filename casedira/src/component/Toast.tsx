import { useApp } from '../state/AppContext'

export default function Toast() {
  const { toast } = useApp()
  return (
    <div
      role="status"
      className={`pointer-events-none fixed bottom-[calc(20px+env(safe-area-inset-bottom,0px))] left-1/2 z-30 -translate-x-1/2 rounded-xl bg-black px-[18px] py-2.5 text-green-200 transition-opacity duration-200 ${
        toast.on ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {toast.message}
    </div>
  )
}
