import { beforeEach, describe, expect, it } from 'vitest'
import { isDeviceNode } from '@/store/types'
import { useTopologyStore } from '@/store/useTopologyStore'
import { ARISTA_LINE_CARDS } from '@/types/topology'
import { ARISTA_7304, modulePorts } from './aristaChassis'
import { cable, port, session } from './cli/testkit'
import { fromTopology, parseTopology, toTopology } from './serialize'

const state = () => useTopologyStore.getState()
const [qsfp, sfp, copper] = ARISTA_LINE_CARDS

function arista() {
  state().addDevice(ARISTA_7304, { x: 0, y: 0 })
  return state().nodes.at(-1)!.id
}

beforeEach(() => state().replaceAll({ nodes: [], edges: [] }))

describe('Arista DCS-7304', () => {
  it('memetakan nomor, speed, dan media untuk ketiga line card', () => {
    const q = modulePorts({ slot: 3, card: qsfp, breakout: [1] })
    expect(q).toHaveLength(35)
    expect(q[3]).toMatchObject({ name: 'Ethernet3/1/4', speed: '10G', media: 'qsfp+' })
    expect(q.at(-1)).toMatchObject({ name: 'Ethernet3/32/1', speed: '40G' })
    for (const [card, media] of [[sfp, 'sfp+'], [copper, 'rj45']] as const) {
      const ports = modulePorts({ slot: 6, card, breakout: [] })
      expect(ports).toHaveLength(52)
      expect(ports[47]).toMatchObject({ name: 'Ethernet6/48', speed: '10G', media })
      expect(ports[48]).toMatchObject({ name: 'Ethernet6/49/1', speed: '40G', media: 'qsfp+' })
    }
  })

  it('menjaga konfigurasi port lama, memblokir perubahan port terhubung, dan menyimpan slot dalam JSON', () => {
    const first = arista()
    const second = arista()
    state().setAristaModule(first, 3, { card: qsfp, breakout: [] })
    state().setAristaModule(second, 6, { card: sfp, breakout: [] })
    const world = { nodes: state().nodes, edges: state().edges }
    const linked = port(world, first, 'Ethernet3/1/1')
    const stable = port(world, first, 'Ethernet3/2/1')
    state().updatePort(first, stable.id, { description: 'UPLINK', linkType: 'trunk', allowedVlans: '125' })
    cable(world, first, linked.name, second, 'Ethernet6/49/1')
    state().replaceAll({ nodes: state().nodes, edges: world.edges })
    state().setAristaModule(first, 3, { card: qsfp, breakout: [1] })
    expect(port(state(), first, linked.name).speed).toBe('40G')
    state().setAristaModule(first, 3, { card: qsfp, breakout: [3] })
    expect(port(state(), first, 'Ethernet3/3/4').speed).toBe('10G')
    expect(port(state(), first, stable.name)).toMatchObject({ id: stable.id, description: 'UPLINK', allowedVlans: '125' })

    const saved = toTopology({ projectId: 'test', projectName: 'Lab', site: '' }, state().nodes, state().edges)
    const parsed = parseTopology(JSON.stringify(saved))
    if (!parsed.ok) throw new Error('JSON tidak valid')
    const imported = fromTopology(parsed.data)
    expect(imported.nodes.filter(isDeviceNode)[0]?.data.aristaModules).toEqual([{ slot: 3, card: qsfp, breakout: [3] }])
    expect(imported.edges[0].sourceHandle).toBe(linked.id)
  })

  it('CLI EOS mengubah VLAN, LACP, IP CIDR, dan rute pada topologi', () => {
    const id = arista()
    state().setAristaModule(id, 3, { card: sfp, breakout: [] })
    const world = { nodes: state().nodes, edges: state().edges }
    const cli = session(world, id)
    expect(cli.run('show version')).toContain('4.22.3M')
    expect(cli.run('show module')).toContain(sfp)
    expect(cli.run('show interfaces status')).toContain('Et3/49/1')
    cli.run('enable')
    cli.run('configure terminal')
    cli.run('interface Et3/1')
    cli.run('switchport mode access')
    cli.run('switchport access vlan 125')
    expect(port(world, id, 'Ethernet3/1')).toMatchObject({ linkType: 'access', pvid: 125 })
    cli.run('interface Ethernet3/2')
    cli.run('channel-group 7 mode active')
    cli.run('interface Po7')
    cli.run('switchport mode trunk')
    cli.run('switchport trunk allowed vlan 125,611')
    expect(cli.data().trunks[0]).toMatchObject({ name: 'Port-Channel7', mode: 'lacp', allowedVlans: '125,611' })
    expect(cli.run('show port-channel summary')).toContain('LACP')
    cli.run('interface Ethernet3/49/1')
    cli.run('no switchport')
    cli.run('ip address 192.0.2.1/30')
    cli.run('exit')
    cli.run('ip route 198.51.100.0/24 192.0.2.2')
    expect(cli.data().staticRoutes).toEqual([{ prefix: '198.51.100.0/24', nextHop: '192.0.2.2' }])
    expect(cli.run('show running-config interface Et3/49/1')).toContain('ip address 192.0.2.1/30')
    expect(cli.run('show running-config')).not.toContain('version 17.9')
  })
})
