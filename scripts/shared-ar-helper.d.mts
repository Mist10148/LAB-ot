import type { Server } from 'node:http'

export function createHelper(options?: { origins?: string[] }): Server
