import test from 'node:test'
import assert from 'node:assert/strict'

import { anonymizeChurchToolsData } from './anonymize.js'

test('anonymizes person and address payloads consistently across ChurchTools shapes', () => {
  const payload = {
    data: [
      {
        id: 12,
        guid: 'D7AC4C66-8DA4-405A-B492-39B5870D2DB6',
        firstName: 'Vanessa',
        lastName: 'Fischer',
        email: 'vanessa@example.com',
        mobile: '+49123456',
        birthday: '1992-03-04',
        street: 'Main St 14',
        zip: '12345',
        city: 'Hamburg',
        domainObject: {
          domainType: 'person',
          domainIdentifier: '12',
          title: 'Vanessa Fischer',
          initials: 'VF',
          domainAttributes: {
            firstName: 'Vanessa',
            lastName: 'Fischer',
            guid: 'D7AC4C66-8DA4-405A-B492-39B5870D2DB6',
          },
        },
        address: {
          id: 9,
          name: 'Home',
          street: 'Main St 14',
          zip: '12345',
          city: 'Hamburg',
          country: 'DE',
          latitude: '53.5500',
          longitude: '9.9900',
        },
      },
    ],
  }

  const anonymized = anonymizeChurchToolsData(payload) as {
    data: Array<{
      firstName: string
      lastName: string
      email: string
      mobile: string
      birthday: string
      street: string
      zip: string
      city: string
      domainObject: {
        title: string
        initials: string
        domainAttributes: {
          firstName: string
          lastName: string
          guid: string
        }
      }
      address: {
        name: string
        street: string
        zip: string
        city: string
        country: string
        latitude: string
        longitude: string
      }
    }>
  }

  const firstResult = anonymized.data[0]

  assert.ok(firstResult)

  assert.equal(firstResult.firstName, 'Person1')
  assert.equal(firstResult.lastName, 'Alias1')
  assert.equal(firstResult.email, 'person1@example.invalid')
  assert.equal(firstResult.mobile, '+49 555 010001')
  assert.equal(firstResult.birthday, '2000-01-01')
  assert.equal(firstResult.street, '1 Example Street')
  assert.equal(firstResult.zip, '10001')
  assert.equal(firstResult.city, 'City 1')
  assert.equal(firstResult.domainObject.title, 'Person 1')
  assert.equal(firstResult.domainObject.initials, 'P1')
  assert.equal(firstResult.domainObject.domainAttributes.firstName, 'Person1')
  assert.equal(firstResult.domainObject.domainAttributes.lastName, 'Alias1')
  assert.equal(
    firstResult.domainObject.domainAttributes.guid,
    '00000000-0000-4000-8000-000000000001',
  )
  assert.equal(firstResult.address.name, 'Address 1')
  assert.equal(firstResult.address.street, '1 Example Street')
  assert.equal(firstResult.address.zip, '10001')
  assert.equal(firstResult.address.city, 'City 1')
  assert.equal(firstResult.address.country, 'ZZ')
  assert.equal(firstResult.address.latitude, '50.0010')
  assert.equal(firstResult.address.longitude, '8.0010')
})

test('anonymizes finance payloads and credential-like fields', () => {
  const payload = {
    transaction: {
      id: 5,
      amount: 12345,
      documentDate: '2025-01-14',
      documentNumber: '4/4',
      note: 'Donation from Max Mustermann',
      accountId: 1,
      contraAccountId: 2,
      donator: {
        domainType: 'person',
        domainIdentifier: '12',
        title: 'Max Mustermann',
        domainAttributes: {
          firstName: 'Max',
          lastName: 'Mustermann',
          guid: '11111111-2222-4333-8444-555555555555',
        },
      },
    },
    statementMovement: {
      id: 7,
      amount: 9999,
      description: 'Ueberweisung Max Mustermann',
      documentDate: '2025-02-01',
      identifier: 'DE1234567890',
      isDebit: false,
      isDonation: true,
      numberInStatement: 1,
      personName: 'Max Mustermann',
      purpose: 'Spende Max Mustermann',
      state: 'booked',
      transactionCode: 'NTRF',
      transactionId: 5,
      valuta: '2025-02-02',
      suggestions: [
        {
          id: 1,
          confidence: 90,
          name: 'Likely match',
          reason: 'Matched by IBAN and name',
          userOverwrite: false,
          value: 'DE1234567890',
          bills: [],
        },
      ],
    },
    client: {
      id: 2,
      name: 'First Client',
      email: 'church@example.com',
      phone: '0123456789',
      postalCode: '98765',
      street: 'Samplestreet 5',
      city: 'Samplecity',
      treasurerId: 12,
    },
    credentials: {
      accessToken: 'access-token-value',
      clientSecret: 'client-secret-value',
      password: 'super-secret-password',
    },
  }

  const anonymized = anonymizeChurchToolsData(payload) as {
    transaction: {
      amount: number
      documentDate: string
      documentNumber: string
      note: string
      donator: {
        title: string
        domainAttributes: {
          firstName: string
          lastName: string
        }
      }
    }
    statementMovement: {
      amount: number
      description: string
      documentDate: string
      identifier: string
      personName: string
      purpose: string
      transactionCode: string
      valuta: string
      suggestions: Array<{
        name: string
        reason: string
        value: string
      }>
    }
    client: {
      name: string
      email: string
      phone: string
      postalCode: string
      street: string
      city: string
    }
    credentials: {
      accessToken: string
      clientSecret: string
      password: string
    }
  }

  assert.equal(anonymized.transaction.amount, 10111)
  assert.equal(anonymized.transaction.documentDate, '2000-01-01')
  assert.equal(anonymized.transaction.documentNumber, 'DOC-0001')
  assert.equal(anonymized.transaction.note, 'Anonymized note 1')
  assert.equal(anonymized.transaction.donator.title, 'Person 1')
  assert.equal(anonymized.transaction.donator.domainAttributes.firstName, 'Person1')
  assert.equal(anonymized.transaction.donator.domainAttributes.lastName, 'Alias1')

  assert.equal(anonymized.statementMovement.amount, 10111)
  assert.equal(anonymized.statementMovement.description, 'Anonymized description 1')
  assert.equal(anonymized.statementMovement.documentDate, '2000-01-01')
  assert.equal(anonymized.statementMovement.identifier, 'FIN-00000001')
  assert.equal(anonymized.statementMovement.personName, 'Finance Person 1')
  assert.equal(anonymized.statementMovement.purpose, 'Anonymized purpose 1')
  assert.equal(anonymized.statementMovement.transactionCode, 'TX-0001')
  assert.equal(anonymized.statementMovement.valuta, '2000-01-01')
  const firstSuggestion = anonymized.statementMovement.suggestions[0]

  assert.ok(firstSuggestion)
  assert.equal(firstSuggestion.name, 'Anonymized name 1')
  assert.equal(
    firstSuggestion.reason,
    'Anonymized reason 1',
  )
  assert.equal(
    firstSuggestion.value,
    'Anonymized value 1',
  )

  assert.equal(anonymized.client.name, 'Anonymized name 2')
  assert.equal(anonymized.client.email, 'finance2@example.invalid')
  assert.equal(anonymized.client.phone, '+49 555 010002')
  assert.equal(anonymized.client.postalCode, '20002')
  assert.equal(anonymized.client.street, '2 Example Street')
  assert.equal(anonymized.client.city, 'City 2')

  assert.equal(anonymized.credentials.accessToken, '[redacted accessToken]')
  assert.equal(anonymized.credentials.clientSecret, '[redacted clientSecret]')
  assert.equal(anonymized.credentials.password, '[redacted password]')
})

test('anonymizes group member history and custom fields in current and previous states', () => {
  const payload = {
    data: [
      {
        id: 101,
        personId: 42,
        groupId: 5,
        date: '2024-03-15T10:00:00Z',
        comment: 'Vertrauliche Bemerkung zum Mitglied',
        current: {
          groupMemberStatus: 'active',
          groupMemberRoleId: 2,
          fields: {
            telefonhandy: '+491761234567',
            geburtsdatum: '1990-01-01',
            custom_note: 'Geheime Information',
          },
        },
        previous: {
          groupMemberStatus: 'requested',
          groupMemberRoleId: 1,
          fields: {
            telefonhandy: '+491700000000',
            geburtsdatum: '1990-01-01',
            custom_note: 'Alte geheime Information',
          },
        },
      },
    ],
  }

  const anonymized = anonymizeChurchToolsData(payload) as {
    data: Array<{
      id: number
      personId: number
      groupId: number
      date: string
      comment: string
      current: {
        groupMemberStatus: string
        groupMemberRoleId: number
        fields: {
          telefonhandy: string
          geburtsdatum: string
          custom_note: string
        }
      }
      previous: {
        groupMemberStatus: string
        groupMemberRoleId: number
        fields: {
          telefonhandy: string
          geburtsdatum: string
          custom_note: string
        }
      }
    }>
  }

  const entry = anonymized.data[0]
  assert.ok(entry)
  assert.equal(entry.id, 101)
  assert.equal(entry.personId, 42)
  assert.equal(entry.groupId, 5)
  assert.equal(entry.comment, 'Anonymized comment 1')
  assert.equal(entry.date, '2000-01-01T12:00:00.000Z')

  assert.equal(entry.current.groupMemberStatus, 'active')
  assert.equal(entry.current.groupMemberRoleId, 2)
  assert.equal(entry.current.fields.telefonhandy, '+49 555 010001')
  assert.equal(entry.current.fields.geburtsdatum, '2000-01-01')
  assert.equal(entry.current.fields.custom_note, 'Anonymized custom_note 1')

  assert.equal(entry.previous.groupMemberStatus, 'requested')
  assert.equal(entry.previous.groupMemberRoleId, 1)
  assert.equal(entry.previous.fields.telefonhandy, '+49 555 010001')
  assert.equal(entry.previous.fields.geburtsdatum, '2000-01-01')
  assert.equal(entry.previous.fields.custom_note, 'Anonymized custom_note 1')
})

test('anonymizes settings payloads with nested module maps and setting item records', () => {
  const nestedPayload = {
    data: {
      churchcore: {
        twoFactorSecret: 'JBSWY3DPEHPK3PXP',
        twoFactorEnabled: true,
        theme: 'dark',
      },
      churchdb: {
        signature: 'Mit freundlichen Grüßen, Max Mustermann\nPastor',
        exportFormat: 'pdf',
      },
    },
  }

  const anonymizedNested = anonymizeChurchToolsData(nestedPayload) as {
    data: {
      churchcore: {
        twoFactorSecret: string
        twoFactorEnabled: boolean
        theme: string
      }
      churchdb: {
        signature: string
        exportFormat: string
      }
    }
  }

  assert.equal(
    anonymizedNested.data.churchcore.twoFactorSecret,
    '[redacted twoFactorSecret]',
  )
  assert.equal(anonymizedNested.data.churchcore.twoFactorEnabled, true)
  assert.equal(anonymizedNested.data.churchcore.theme, '[redacted text]')
  assert.equal(anonymizedNested.data.churchdb.signature, 'Anonymized signature 1')
  assert.equal(anonymizedNested.data.churchdb.exportFormat, '[redacted text]')

  const arrayPayload = {
    data: [
      {
        module: 'churchcore',
        attribute: 'twoFactorSecret',
        value: 'JBSWY3DPEHPK3PXP',
      },
      {
        module: 'churchdb',
        attribute: 'signature',
        value: 'Mit freundlichen Grüßen, Erika Mustermann',
      },
    ],
  }

  const anonymizedArray = anonymizeChurchToolsData(arrayPayload) as {
    data: Array<{
      module: string
      attribute: string
      value: string
    }>
  }

  assert.equal(anonymizedArray.data[0]?.attribute, 'twoFactorSecret')
  assert.equal(anonymizedArray.data[0]?.value, '[redacted twoFactorSecret]')
  assert.equal(anonymizedArray.data[1]?.attribute, 'signature')
  assert.equal(anonymizedArray.data[1]?.value, 'Anonymized signature 2')
})

test('anonymizes arbitrary strings nested in person setting values', () => {
  const payload = {
    data: [
      {
        module: 'churchservice',
        attribute: 'selectedAbsentPersons',
        value: {
          selections: [
            {
              lastUsed: '2026-08-07',
              bezeichnung: 'Max Mustermann',
              id: '42',
            },
          ],
        },
      },
      {
        module: 'global',
        attribute: 'seletedSimluatePersons',
        value: [
          {
            displayName: 'Erika Beispiel',
            aliases: ['Erika', 'E. Beispiel'],
            personId: 43,
            custom: {
              module: 'Confidential module note',
              attribute: 'Confidential attribute note',
              value: 'Confidential value',
            },
          },
        ],
      },
    ],
  }

  const anonymized = anonymizeChurchToolsData(payload) as {
    data: [
      {
        module: string
        attribute: string
        value: {
          selections: Array<{ lastUsed: string; bezeichnung: string; id: string }>
        }
      },
      {
        module: string
        attribute: string
        value: Array<{
          displayName: string
          aliases: string[]
          personId: number
          custom: { module: string; attribute: string; value: string }
        }>
      },
    ]
  }

  assert.equal(anonymized.data[0]?.module, 'churchservice')
  assert.equal(anonymized.data[0]?.attribute, 'selectedAbsentPersons')
  assert.equal(
    anonymized.data[0]?.value.selections[0]?.bezeichnung,
    'Anonymized bezeichnung 1',
  )
  assert.equal(anonymized.data[0]?.value.selections[0]?.id, 'Anonymized id 1')
  assert.deepEqual(anonymized.data[1]?.value[0]?.aliases, [
    'Anonymized setting value 2',
    'Anonymized setting value 2',
  ])
  assert.equal(anonymized.data[1]?.value[0]?.displayName, 'Anonymized displayName 2')
  assert.equal(anonymized.data[1]?.value[0]?.personId, 43)
  assert.deepEqual(anonymized.data[1]?.value[0]?.custom, {
    module: 'Anonymized module 2',
    attribute: 'Anonymized attribute 2',
    value: 'Anonymized value 2',
  })
})

test('anonymizes person startpage items and redacts unclassified widget text', () => {
  const payload = {
    data: [
      {
        key: 'birthday-next',
        title: 'Geburtstage',
        items: [
          {
            title: 'Max Mustermann',
            summaryText: 'Wird 42 am 10.09.2026',
            details: {
              domainObject: {
                id: 42,
                domainType: 'person',
                domainIdentifier: '42',
                title: 'Max Mustermann',
                domainAttributes: {
                  firstName: 'Max',
                  lastName: 'Mustermann',
                  birthday: '1984-09-10',
                },
              },
            },
          },
          {
            title: 'Gottesdienst',
            summaryText: 'Sonntag, 10:00 Uhr',
            details: {
              domainObject: {
                id: 7,
                domainType: 'event',
                domainIdentifier: '7',
                title: 'Gottesdienst',
              },
            },
          },
        ],
      },
    ],
  }

  const anonymized = anonymizeChurchToolsData(payload) as typeof payload
  const birthdayItem = anonymized.data[0]?.items[0]
  const appointmentItem = anonymized.data[0]?.items[1]

  assert.equal(anonymized.data[0]?.title, '[redacted text]')
  assert.equal(birthdayItem?.title, 'Person 1')
  assert.equal(birthdayItem?.summaryText, 'Anonymized summaryText 1')
  assert.equal(birthdayItem?.details.domainObject.title, 'Person 1')
  assert.equal(birthdayItem?.details.domainObject.domainAttributes?.firstName, 'Person1')
  assert.equal(birthdayItem?.details.domainObject.domainAttributes?.lastName, 'Alias1')
  assert.equal(appointmentItem?.title, '[redacted text]')
  assert.equal(appointmentItem?.summaryText, '[redacted text]')
})

test('anonymizes log entry payloads from /logs including personName, message, and simulated users', () => {
  const payload = {
    data: [
      {
        id: 1001,
        date: '2024-05-01T10:00:00Z',
        domainId: 42,
        domainType: 'person',
        level: 3,
        message: 'User max.mustermann@example.com updated profile details',
        personId: 42,
        personName: 'Max Mustermann',
        person: {
          id: 42,
          firstName: 'Max',
          lastName: 'Mustermann',
          email: 'max.mustermann@example.com',
        },
      },
      {
        id: 1002,
        date: '2024-05-01T10:05:00Z',
        domainId: 5,
        domainType: 'group',
        level: 2,
        message: 'Admin erika@example.com changed group status for member 42',
        personId: 99,
        personName: 'Erika Mustermann',
        simulatePersonId: 42,
        simulatePersonName: 'Max Mustermann',
        simulatePerson: {
          id: 42,
          firstName: 'Max',
          lastName: 'Mustermann',
        },
      },
      {
        id: 1003,
        date: '2024-05-01T10:10:00Z',
        domainId: 1,
        domainType: 'system',
        level: 1,
        message: 'Automatic cleanup executed by system cronjob',
        personId: -1,
        personName: 'System',
        person: null,
      },
    ],
  }

  const anonymized = anonymizeChurchToolsData(payload) as {
    data: Array<{
      id: number
      date: string
      domainId: number
      domainType: string
      level: number
      message: string
      personId: number
      personName: string
      person: {
        id: number
        firstName: string
        lastName: string
        email?: string
      } | null
      simulatePersonId?: number
      simulatePersonName?: string
      simulatePerson?: {
        id: number
        firstName: string
        lastName: string
      } | null
    }>
  }

  const entry1 = anonymized.data[0]
  assert.ok(entry1)
  assert.equal(entry1.id, 1001)
  assert.equal(entry1.personId, 42)
  assert.equal(entry1.personName, 'Person1 Alias1')
  assert.equal(entry1.person?.firstName, 'Person1')
  assert.equal(entry1.person?.lastName, 'Alias1')
  assert.equal(entry1.person?.email, 'person1@example.invalid')
  assert.equal(entry1.message, 'Anonymized message 1')

  const entry2 = anonymized.data[1]
  assert.ok(entry2)
  assert.equal(entry2.id, 1002)
  assert.equal(entry2.personId, 99)
  assert.equal(entry2.personName, 'Person2 Alias2')
  assert.equal(entry2.simulatePersonId, 42)
  assert.equal(entry2.simulatePersonName, 'Person1 Alias1')
  assert.equal(entry2.simulatePerson?.firstName, 'Person1')
  assert.equal(entry2.simulatePerson?.lastName, 'Alias1')
  assert.equal(entry2.message, 'Anonymized message 2')

  const entry3 = anonymized.data[2]
  assert.ok(entry3)
  assert.equal(entry3.id, 1003)
  assert.equal(entry3.personId, -1)
  assert.equal(entry3.personName, 'System')
  assert.equal(entry3.person, null)
})

test('redacts entire unclassified strings rather than guessing which parts are personal', () => {
  const payload = {
    customNotice: 'Contact support at support@example.com for further questions',
  }

  const anonymized = anonymizeChurchToolsData(payload) as {
    customNotice: string
  }

  assert.equal(
    anonymized.customNotice,
    '[redacted text]',
  )
})

test('respects anonymizePostalCodes: false by preserving postal codes while anonymizing address details', () => {
  const payload = {
    person: {
      id: 1,
      firstName: 'Maria',
      lastName: 'Muster',
      street: 'Hauptstraße 12',
      zip: '70173',
      city: 'Stuttgart',
    },
    address: {
      name: 'Büro',
      postalcode: '10115',
      street: 'Friedrichstraße 1',
      country: 'DE',
    },
  }

  const anonymized = anonymizeChurchToolsData(payload, {
    anonymizePostalCodes: false,
  }) as {
    person: { firstName: string; zip: string; street: string; city: string }
    address: { postalcode: string; street: string }
  }

  assert.equal(anonymized.person.firstName, 'Person1')
  assert.equal(anonymized.person.zip, '70173')
  assert.equal(anonymized.person.street, '1 Example Street')
  assert.equal(anonymized.address.postalcode, '10115')
})

test('respects anonymizeFinanceAmounts: false for numeric and string amounts while anonymizing notes', () => {
  const payload = {
    transaction: {
      amount: 450.75,
      balance: 1200.5,
      budget: '93847.61',
      documentDate: '2024-01-01',
      documentNumber: 'DOC-100',
      note: 'Monatsbeitrag',
      donator: {
        id: 1,
        firstName: 'Max',
        lastName: 'Mustermann',
      },
    },
  }

  const anonymized = anonymizeChurchToolsData(payload, {
    anonymizeFinanceAmounts: false,
  }) as {
    transaction: { amount: number; balance: number; budget: string; note: string; donator: { firstName: string } }
  }

  assert.equal(anonymized.transaction.amount, 450.75)
  assert.equal(anonymized.transaction.balance, 1200.5)
  assert.equal(anonymized.transaction.budget, '93847.61')
  assert.equal(anonymized.transaction.note, 'Anonymized note 1')
  assert.equal(anonymized.transaction.donator.firstName, 'Person1')
})
