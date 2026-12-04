import { qsfpPorts } from '@/lib/aristaChassis'
import type { DeviceNode } from '@/store/types'
import { useTopologyStore } from '@/store/useTopologyStore'
import { ARISTA_LINE_CARDS, ARISTA_SLOTS } from '@/types/topology'

export function AristaModules({ device }: { device: DeviceNode }) {
  const setModule = useTopologyStore((state) => state.setAristaModule)
  return (
    <fieldset className="space-y-2">
      <legend className="label">Line card</legend>
      {ARISTA_SLOTS.map((slot) => {
        const module = device.data.aristaModules?.find((item) => item.slot === slot)
        return (
          <div key={slot}>
            <label className="label" htmlFor={`arista-slot-${slot}`}>Slot {slot}</label>
            <select
              id={`arista-slot-${slot}`}
              className="field"
              value={module?.card ?? ''}
              onChange={(event) => {
                const card = ARISTA_LINE_CARDS.find((model) => model === event.target.value)
                setModule(device.id, slot, card ? { card, breakout: [] } : null)
              }}
            >
              <option value="">Kosong</option>
              {ARISTA_LINE_CARDS.map((card) => <option key={card}>{card}</option>)}
            </select>
            {module && (
              <details className="mt-1 text-[11px]">
                <summary className="cursor-pointer">Breakout QSFP+ 4×10G ({module.breakout.length})</summary>
                <div className="mt-1 grid grid-cols-4 gap-1">
                  {qsfpPorts(module.card).map((port) => (
                    <label key={port} className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        aria-label={`Breakout slot ${slot} port ${port}`}
                        checked={module.breakout.includes(port)}
                        onChange={(event) => setModule(device.id, slot, {
                          card: module.card,
                          breakout: event.target.checked
                            ? [...module.breakout, port]
                            : module.breakout.filter((item) => item !== port),
                        })}
                      />
                      {port}
                    </label>
                  ))}
                </div>
              </details>
            )}
          </div>
        )
      })}
    </fieldset>
  )
}
