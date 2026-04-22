import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

import { ChurchToolsApiClient } from '../churchtools.js'
import { asTextResult } from '../format.js'

export function registerCalendarAppointmentTools(
  server: McpServer,
  apiClient: ChurchToolsApiClient,
) {
  server.registerTool(
    'churchtools_create_calendar_appointment',
    {
      title: 'Create a ChurchTools calendar appointment',
      description:
        'Create a new appointment in a ChurchTools calendar. If calendarId is omitted, the tool fetches available calendars and asks the user which calendar to use before creating the appointment.',
      inputSchema: {
        calendarId: z.number().int().positive().optional(),
        title: z.string().min(1).max(255),
        startDate: z
          .string()
          .min(1)
          .describe("Appointment start as ISO date-time, e.g. '2026-04-22T10:00:00Z', or ISO date for all-day appointments."),
        endDate: z
          .string()
          .min(1)
          .describe("Appointment end as ISO date-time, e.g. '2026-04-22T11:00:00Z', or ISO date for all-day appointments."),
        allDay: z.boolean().optional(),
        description: z.string().max(4096).nullable().optional(),
        subtitle: z.string().max(255).nullable().optional(),
        link: z.string().max(255).nullable().optional(),
        isInternal: z.boolean().optional(),
        onBehalfOfPid: z.number().int().positive().nullable().optional(),
        repeatId: z.union([
          z.literal(0),
          z.literal(1),
          z.literal(7),
          z.literal(31),
          z.literal(32),
          z.literal(365),
          z.literal(999),
        ]).optional(),
        repeatFrequency: z.number().int().positive().nullable().optional(),
        repeatUntil: z.string().nullable().optional(),
        repeatOption: z.number().int().nullable().optional(),
        bookings: z
          .array(
            z.object({
              leadTimeMinutes: z.number().int().min(0).max(20160),
              afterwardMinutes: z.number().int().min(0).max(1440),
              resourceId: z.number().int().positive(),
              statusId: z.number().int(),
            }),
          )
          .optional(),
        events: z
          .array(
            z.object({
              eventTemplateId: z.number().int().positive().optional(),
              startDate: z.string().min(1).optional(),
              adminIds: z.array(z.number().int().positive()).optional(),
              note: z.string().max(4096).nullable().optional(),
              services: z
                .array(
                  z.object({
                    serviceId: z.number().int().positive(),
                    count: z.number().int().min(0).max(100),
                  }),
                )
                .optional(),
              facts: z.array(z.record(z.any())).optional(),
            }),
          )
          .optional(),
        meetingRequests: z
          .array(
            z.object({
              inviteeId: z.number().int().positive(),
            }),
          )
          .optional(),
      },
    },
    async (args) => {
      const calendarId = args.calendarId ?? await chooseCalendarId(server, apiClient)
      const body = {
        title: args.title,
        startDate: args.startDate,
        endDate: args.endDate,
        allDay: args.allDay ?? false,
        description: args.description ?? null,
        subtitle: args.subtitle ?? null,
        link: args.link ?? null,
        isInternal: args.isInternal ?? false,
        onBehalfOfPid: args.onBehalfOfPid ?? null,
        repeatId: args.repeatId ?? 0,
        repeatFrequency: args.repeatFrequency ?? null,
        repeatUntil: args.repeatUntil ?? null,
        repeatOption: args.repeatOption ?? null,
        address: null,
        additionals: [],
        exceptions: [],
        bookings: args.bookings ?? [],
        events: args.events ?? [],
        meetingrequests: args.meetingRequests ?? [],
      }

      const response = await apiClient.request({
        method: 'POST',
        path: `/calendars/${calendarId}/appointments`,
        query: undefined,
        headers: undefined,
        body,
        maxResponseCharacters: undefined,
      })

      return asTextResult({
        calendarId,
        created: response.ok,
        requestBody: body,
        response,
      })
    },
  )
}

type CalendarOption = {
  id: number
  name?: string
  type?: string
  color?: string
}

async function chooseCalendarId(
  server: McpServer,
  apiClient: ChurchToolsApiClient,
): Promise<number> {
  const calendars = await fetchCalendarOptions(apiClient)

  if (calendars.length === 0) {
    throw new Error('No ChurchTools calendars are available for the configured login token.')
  }

  try {
    const result = await server.server.elicitInput(
      {
        mode: 'form',
        message: 'Which ChurchTools calendar should the appointment be created in?',
        requestedSchema: {
          type: 'object',
          properties: {
            calendarId: {
              type: 'string',
              title: 'Calendar',
              oneOf: calendars.map((calendar) => ({
                const: String(calendar.id),
                title: formatCalendarOption(calendar),
              })),
              default: String(calendars[0]!.id),
            },
          },
          required: ['calendarId'],
        },
      },
    )

    if (result.action !== 'accept') {
      throw new Error('Calendar selection was not accepted by the user.')
    }

    const selectedCalendarId = Number(result.content?.calendarId)

    if (!Number.isInteger(selectedCalendarId) || selectedCalendarId <= 0) {
      throw new Error('Calendar selection did not include a valid calendar ID.')
    }

    return selectedCalendarId
  } catch (error) {
    if (error instanceof Error && error.message.includes('Client does not support form elicitation')) {
      throw new Error(
        [
          'A calendar must be selected before creating the appointment, but this MCP client does not support form elicitation.',
          'Call this tool again with calendarId set to one of these calendars:',
          ...calendars.map((calendar) => `- ${formatCalendarOption(calendar)}`),
        ].join('\n'),
      )
    }

    throw error
  }
}

async function fetchCalendarOptions(apiClient: ChurchToolsApiClient): Promise<CalendarOption[]> {
  const response = await apiClient.request({
    method: 'GET',
    path: '/calendars',
    query: undefined,
    headers: undefined,
    body: undefined,
    maxResponseCharacters: undefined,
  })

  if (!response.ok) {
    throw new Error(`Could not load ChurchTools calendars: ${response.status} ${response.statusText}`)
  }

  const body = response.body
  const data = isRecord(body) && Array.isArray(body.data) ? body.data : []

  return data.reduce<CalendarOption[]>((options, entry) => {
    if (!isRecord(entry) || typeof entry.id !== 'number') {
      return options
    }

    const calendar: CalendarOption = { id: entry.id }

    if (typeof entry.name === 'string') {
      calendar.name = entry.name
    }

    if (typeof entry.type === 'string') {
      calendar.type = entry.type
    }

    if (typeof entry.color === 'string') {
      calendar.color = entry.color
    }

    options.push(calendar)
    return options
  }, [])
}

function formatCalendarOption(calendar: CalendarOption): string {
  const label = calendar.name ? `${calendar.name} (${calendar.id})` : `Calendar ${calendar.id}`
  return calendar.type ? `${label}, ${calendar.type}` : label
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
