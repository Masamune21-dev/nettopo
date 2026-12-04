import { ARISTA_LINE_CARDS, ARISTA_SLOTS, type AristaLineCard, type AristaModule, type Port } from '@/types/topology'
import type { ExpandedPort } from './ports'

export const ARISTA_7304 = 'arista-dcs-7304'
export const EOS_VERSION = '4.22.3M'
export const ARISTA_CARD_SPECS = {
  [ARISTA_LINE_CARDS[0]]: { qsfpStart: 1, qsfpEnd: 32, accessMedia: 'sfp+' },
  [ARISTA_LINE_CARDS[1]]: { qsfpStart: 49, qsfpEnd: 52, accessMedia: 'sfp+' },
  [ARISTA_LINE_CARDS[2]]: { qsfpStart: 49, qsfpEnd: 52, accessMedia: 'rj45' },
} as const

export function qsfpPorts(card: AristaLineCard): number[] {
  const { qsfpStart, qsfpEnd } = ARISTA_CARD_SPECS[card]
  return Array.from({ length: qsfpEnd - qsfpStart + 1 }, (_, index) => qsfpStart + index)
}

export function modulePorts(module: AristaModule): ExpandedPort[] {
  const { slot, card, breakout } = module
  const { qsfpStart, accessMedia } = ARISTA_CARD_SPECS[card]
  const group = `Slot ${slot}`
  const access = Array.from({ length: qsfpStart - 1 }, (_, index): ExpandedPort => ({
    name: `Ethernet${slot}/${index + 1}`, speed: '10G', media: accessMedia, group,
  }))
  const uplinks = qsfpPorts(card).flatMap((port) =>
    Array.from({ length: breakout.includes(port) ? 4 : 1 }, (_, lane): ExpandedPort => ({
      name: `Ethernet${slot}/${port}/${lane + 1}`,
      speed: breakout.includes(port) ? '10G' : '40G',
      media: 'qsfp+',
      group,
    })),
  )
  return [...access, ...uplinks]
}

export function chassisInventory(modules: AristaModule[], ports: Port[]): string[] {
  const supervisor = [1, 2].flatMap((slot) => {
    const count = ports.filter((port) => port.name.startsWith(`Management${slot}/`)).length
    return count ? [`${slot}    ${count}      Supervisor 7300X`] : []
  })
  const cards = ARISTA_SLOTS.flatMap((slot) => {
    const module = modules.find((item) => item.slot === slot)
    return module ? [`${slot}    ${modulePorts(module).length}      ${module.card}`] : []
  })
  return ['Module  Ports  Model', ...supervisor, ...cards]
}
