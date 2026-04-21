import * as cheerio from 'cheerio'
import { NodeHtmlMarkdown } from 'node-html-markdown'

import type { AcademySearchResult } from './types.js'

const ACADEMY_ORIGIN = 'https://churchtools.academy'

export class ChurchToolsAcademyClient {
  private readonly nonceCache = new Map<string, string | null>()

  constructor(private readonly defaultLocale: string) {}

  async search(query: string, limit = 10, locale = this.defaultLocale) {
    const nonce = await this.getNonce(locale)
    const url = new URL(`/${locale}/wp-json/betterdocs/v1/search`, ACADEMY_ORIGIN)
    url.searchParams.set('s', query)

    const headers = new Headers({
      Accept: 'application/json, */*;q=0.1',
      Referer: `${ACADEMY_ORIGIN}/${locale}/`,
    })

    if (nonce) {
      headers.set('X-WP-Nonce', nonce)
    }

    const response = await fetch(url, { headers })

    if (!response.ok) {
      throw new Error(
        `ChurchTools Academy search failed with ${response.status} ${response.statusText}`,
      )
    }

    const payload = (await response.json()) as Array<{
      title?: string
      post_type?: string
      permalink?: string
      taxonomies?: string
    }>

    return payload.slice(0, limit).map<AcademySearchResult>((entry) => ({
      title: entry.title ?? '',
      postType: entry.post_type ?? '',
      permalink: entry.permalink ?? '',
      taxonomies: entry.taxonomies ?? '',
    }))
  }

  async readArticle(url: string) {
    const parsedUrl = new URL(url)

    if (parsedUrl.origin !== ACADEMY_ORIGIN) {
      throw new Error('Only ChurchTools Academy URLs are supported.')
    }

    const response = await fetch(parsedUrl)

    if (!response.ok) {
      throw new Error(
        `Failed to load ChurchTools Academy article: ${response.status} ${response.statusText}`,
      )
    }

    const html = await response.text()
    const $ = cheerio.load(html)

    $('script, style, nav, footer, .betterdocs-sidebar, .betterdocs-toc, .betterdocs-article-reactions').remove()
    $('.ct-artikel-zum-weiterlesen').remove()

    const title = cleanText(
      $('h1.entry-title, h1.elementor-heading-title, title').first().text(),
    )
    const updatedAt = cleanText($('.betterdocs-updated-date-wrapper').first().text())
    const contentRoot =
      $('#betterdocs-single-content').first() ||
      $('.betterdocs-content').first() ||
      $('article').first() ||
      $('main').first() ||
      $('body').first()

    const markdown = NodeHtmlMarkdown.translate(contentRoot.html() ?? '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()

    return {
      title,
      url: parsedUrl.toString(),
      updatedAt: updatedAt || null,
      markdown,
    }
  }

  private async getNonce(locale: string): Promise<string | null> {
    if (this.nonceCache.has(locale)) {
      return this.nonceCache.get(locale) ?? null
    }

    const homepageUrl = `${ACADEMY_ORIGIN}/${locale}/`
    const response = await fetch(homepageUrl)

    if (!response.ok) {
      this.nonceCache.set(locale, null)
      return null
    }

    const html = await response.text()
    const match =
      html.match(/searchModalConfig\s*=\s*\{"nonce":"([^"]+)"\}/) ??
      html.match(/wp\.apiFetch\.createNonceMiddleware\(\s*"([^"]+)"\s*\)/)

    const nonce = match?.[1] ?? null
    this.nonceCache.set(locale, nonce)
    return nonce
  }
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}
