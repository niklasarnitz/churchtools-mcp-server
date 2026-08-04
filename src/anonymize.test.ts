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
  assert.equal(firstSuggestion.name, 'Likely match')
  assert.equal(
    firstSuggestion.reason,
    'Anonymized reason 1',
  )
  assert.equal(
    firstSuggestion.value,
    'Anonymized value 1',
  )

  assert.equal(anonymized.client.name, 'First Client')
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
