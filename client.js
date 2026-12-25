/** Browser half: header chip follows the session model provider; hover shows every provider. */
window.__ModuleLoader__.load({
  id: '@local/dsh-usage-header',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const NS = 'usage-header'
    const API = '/api/dsh-usage-header'
    const GROK_API = '/api/llm-xai-oauth/account'
    const VERTEX_API = '/api/dsh-usage-header/vertex'
    const CHATGPT_API = '/api/dsh-usage-header/chatgpt'

    const en = {
      label: 'Usage',
      usageTitle: 'Usage',
      commandCode: 'Command Code usage',
      commandCodeName: 'Command Code',
      fiveHour: '5h',
      weekly: 'Week',
      monthly: 'Month',
      period: 'Period',
      resets: 'resets in {time}',
      resetsAt: 'resets {time}',
      quotaLeft: '{remaining}% left',
      windowDetail: '{used} / {cap} credits used · {percent}%',
      monthlyDetail: '{used} / {total} credits used · {remaining} left',
      quotaDetail: '{used}% used · {remaining}% left',
      loginRequired: 'Sign in required',
      loading: 'Loading usage',
      pending: 'Loading',
      unavailable: 'Unavailable',
      error: 'Usage unavailable',
      noKey: 'No Command Code API key',
      planFallback: 'Command Code',
      grokName: 'Grok',
      vertexName: 'Vertex',
      chatgptName: 'ChatGPT',
      credit: 'Credit',
      vertexCreditDetail: '₩{used} / ₩{total} est. (exp. {expires})',
      today: 'Today',
      vertexTodayTokens: '{tokens} tok today',
      vertexUsageLine: '{label}: {total} tokens ({input} in · {output} out)',
      vertexNoUsage: 'No Vertex usage recorded',
      vertexNoUsageShort: 'No usage',
      vertexNoCredential: 'Vertex credentials not set',
      vertexNoCredentialShort: 'No credentials',
      vertexPermission: 'Monitoring read permission needed',
      vertexPermissionShort: 'Access needed',
    }
    const ko = {
      label: '사용량',
      usageTitle: '사용량',
      commandCode: 'Command Code 사용량',
      commandCodeName: 'Command Code',
      fiveHour: '5시간',
      weekly: '주간',
      monthly: '월간',
      period: '기간',
      resets: '{time} 후 초기화',
      resetsAt: '{time} 초기화',
      quotaLeft: '{remaining}% 남음',
      windowDetail: '{used} / {cap} 크레딧 사용 · {percent}%',
      monthlyDetail: '{used} / {total} 크레딧 사용 · 잔여 {remaining}',
      quotaDetail: '{used}% 사용 · {remaining}% 남음',
      loginRequired: '로그인 필요',
      loading: '사용량 불러오는 중',
      pending: '불러오는 중',
      unavailable: '사용량 없음',
      error: '사용량을 불러올 수 없음',
      noKey: 'Command Code API 키 없음',
      planFallback: 'Command Code',
      grokName: 'Grok',
      vertexName: 'Vertex',
      chatgptName: 'ChatGPT',
      credit: '크레딧',
      vertexCreditDetail: '₩{used} / ₩{total} 추정 (만료 {expires})',
      today: '오늘',
      vertexTodayTokens: '오늘 {tokens} 토큰',
      vertexUsageLine: '{label}: {total} 토큰 (입력 {input} · 출력 {output})',
      vertexNoUsage: 'Vertex 사용 기록 없음',
      vertexNoUsageShort: '사용 없음',
      vertexNoCredential: 'Vertex 자격 증명 없음',
      vertexNoCredentialShort: '자격 증명 없음',
      vertexPermission: '모니터링 읽기 권한 필요',
      vertexPermissionShort: '권한 필요',
    }
    const zh = {
      label: '用量',
      usageTitle: '用量',
      commandCode: 'Command Code 用量',
      commandCodeName: 'Command Code',
      fiveHour: '5 小时',
      weekly: '每周',
      monthly: '每月',
      period: '周期',
      resets: '{time} 后重置',
      resetsAt: '{time} 重置',
      quotaLeft: '剩余 {remaining}%',
      windowDetail: '已用 {used} / {cap} 额度 · {percent}%',
      monthlyDetail: '已用 {used} / {total} 额度 · 剩余 {remaining}',
      quotaDetail: '已用 {used}% · 剩余 {remaining}%',
      loginRequired: '需要登录',
      loading: '正在读取用量',
      pending: '读取中',
      unavailable: '暂无用量',
      error: '无法读取用量',
      noKey: '没有 Command Code API 密钥',
      planFallback: 'Command Code',
      grokName: 'Grok',
      vertexName: 'Vertex',
      chatgptName: 'ChatGPT',
      credit: '额度',
      vertexCreditDetail: '₩{used} / ₩{total} 预估（到期 {expires}）',
      today: '今日',
      vertexTodayTokens: '今日 {tokens} token',
      vertexUsageLine: '{label}: {total} token（输入 {input} · 输出 {output}）',
      vertexNoUsage: '暂无 Vertex 用量记录',
      vertexNoUsageShort: '暂无用量',
      vertexNoCredential: '未设置 Vertex 凭据',
      vertexNoCredentialShort: '无凭据',
      vertexPermission: '需要监控读取权限',
      vertexPermissionShort: '需要权限',
    }

    let shared = { at: 0, data: null, promise: null }
    let usagePopoverSeq = 0
    function fetchUsage(force) {
      const now = Date.now()
      if (!force && shared.data && now - shared.at < 30000) return Promise.resolve(shared.data)
      if (shared.promise && !force) return shared.promise
      const request = fetch(API + (force ? '?refresh=1' : ''), {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
      }).then(async (response) => {
        if (!response.ok) throw new Error('HTTP ' + response.status)
        return response.json()
      }).then((data) => {
        shared = { at: Date.now(), data, promise: null }
        return data
      }).catch((error) => {
        if (shared.promise === request) shared.promise = null
        throw error
      })
      shared.promise = request
      return request
    }

    async function fetchGrok() {
      try {
        const response = await fetch(GROK_API, {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
        })
        if (response.status === 404) return { status: 'absent' }
        if (!response.ok) return { status: 'error', error: 'HTTP ' + response.status }
        const data = await response.json()
        if (data && data.phase === 'signed-in' && Number.isFinite(data.usedPercent)) {
          return { status: 'ok', data }
        }
        if (data && ['signed-out', 'unverified'].includes(data.phase)) {
          return { status: 'login-required', data }
        }
        if (data && data.phase === 'error') return { status: 'error', data }
        if (data && ['checking', 'reading-credit', 'waiting'].includes(data.phase)) {
          return { status: 'loading', data }
        }
        return { status: 'unavailable', data }
      } catch (error) {
        return { status: 'error', error: error instanceof Error ? error.message : String(error) }
      }
    }

    async function fetchVertex() {
      try {
        const timezoneOffset = new Date().getTimezoneOffset()
        const response = await fetch(`${VERTEX_API}?tz=${encodeURIComponent(String(timezoneOffset))}`, {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
        })
        if (!response.ok) return { status: 'error', error: 'HTTP ' + response.status }
        const data = await response.json()
        if (data && data.ok === true && data.today && data.month) return { status: 'ok', data }
        if (data && data.code === 'no-credential') return { status: 'no-credential', data }
        if (data && data.code === 'permission') return { status: 'permission', data }
        return { status: 'error', error: data && data.code ? String(data.code) : 'Vertex usage unavailable', data }
      } catch (error) {
        return { status: 'error', error: error instanceof Error ? error.message : String(error) }
      }
    }

    async function fetchChatgpt() {
      try {
        const response = await fetch(CHATGPT_API, {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
        })
        if (!response.ok) return { status: 'error', error: 'HTTP ' + response.status }
        const data = await response.json()
        if (data && data.ok === true) return { status: 'ok', data }
        if (data && data.code === 'no-credential') return { status: 'no-credential', data }
        if (data && data.code === 'login-required') return { status: 'login-required', data }
        return { status: 'error', error: data && data.code ? String(data.code) : 'ChatGPT usage unavailable', data }
      } catch (error) {
        return { status: 'error', error: error instanceof Error ? error.message : String(error) }
      }
    }

    function useHeaderUsage() {
      const [state, setState] = React.useState({
        cc: { phase: 'loading', data: shared.data, error: null },
        grok: { status: 'loading' },
        vertex: { status: 'loading' },
        chatgpt: { status: 'loading' },
      })
      React.useEffect(() => {
        let alive = true
        const loadCC = () => {
          fetchUsage(false).then((data) => {
            if (alive) setState((previous) => ({ ...previous, cc: { phase: 'ready', data, error: null } }))
          }).catch((error) => {
            if (alive) setState((previous) => ({
              ...previous,
              cc: { ...previous.cc, phase: 'error', error: error instanceof Error ? error.message : String(error) },
            }))
          })
        }
        const loadGrok = () => {
          fetchGrok().then((grok) => {
            if (alive) setState((previous) => ({ ...previous, grok }))
          })
        }
        const loadVertex = () => {
          fetchVertex().then((vertex) => {
            if (alive) setState((previous) => ({ ...previous, vertex }))
          })
        }
        const loadChatgpt = () => {
          fetchChatgpt().then((chatgpt) => {
            if (alive) setState((previous) => ({ ...previous, chatgpt }))
          })
        }
        loadCC()
        loadGrok()
        loadVertex()
        loadChatgpt()
        const timer = setInterval(() => {
          if (document.hidden) return
          loadCC()
          loadGrok()
          loadVertex()
          loadChatgpt()
        }, 60000)
        const onVisibility = () => {
          if (document.hidden) return
          loadCC()
          loadGrok()
          loadVertex()
          loadChatgpt()
        }
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          alive = false
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [])
      return state
    }

    function translator(t) {
      return (key, params) => {
        let value
        try { value = t(key) } catch { /* fall through */ }
        if (typeof value !== 'string' || value === key) value = en[key] ?? key
        if (!params) return value
        return value.replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match)
      }
    }

    function fmtNum(value) {
      if (!Number.isFinite(value)) return '—'
      if (Number.isInteger(value)) return String(value)
      return value.toFixed(value < 10 ? 2 : 1).replace(/\.?0+$/, '')
    }

    function fmtTokens(value) {
      const n = Number(value)
      if (!Number.isFinite(n)) return '—'
      const trim = (text) => text.replace(/\.0+$/, '')
      if (n < 1000) return String(Math.round(n))
      if (n < 1_000_000) return `${trim((n / 1000).toFixed(1))}K`
      if (n < 1_000_000_000) return `${trim((n / 1_000_000).toFixed(1))}M`
      return `${trim((n / 1_000_000_000).toFixed(1))}B`
    }

    function clampPercent(value) {
      return Math.max(0, Math.min(100, Number(value)))
    }

    function durationText(ms) {
      if (!Number.isFinite(ms) || ms <= 0) return null
      const minutes = Math.ceil(ms / 60000)
      if (minutes < 60) return `${minutes}m`
      const hours = Math.floor(minutes / 60)
      const rem = minutes % 60
      if (hours < 48) return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`
      const days = Math.floor(hours / 24)
      const remHours = hours % 24
      return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`
    }

    function barColor(percent) {
      if (percent >= 90) return 'var(--dsw-alias-state-error-primary, #e5484d)'
      if (percent >= 70) return 'var(--dsw-alias-state-warn-primary, #e8a317)'
      return 'var(--dsw-alias-brand-primary, #5b7cfa)'
    }

    function Bar({ label, percent, optional = false }) {
      if (!Number.isFinite(percent)) return null
      const pct = clampPercent(percent)
      return h('span', { className: `duh-bar${optional ? ' duh-optional' : ''}` },
        h('span', { className: 'duh-barLabel' }, label),
        h('span', { className: 'duh-track' },
          h('span', {
            className: 'duh-fill',
            style: { width: `${pct}%`, backgroundColor: barColor(pct) },
          })),
        h('span', { className: 'duh-barValue' }, `${Math.round(pct)}%`))
    }

    function Provider({ name, plan, compact, children }) {
      return h('span', { className: 'duh-provider' },
        h('span', { className: 'duh-pname' }, name),
        plan ? h('span', { className: 'duh-plan' }, plan) : null,
        compact ? h('span', { className: 'duh-compact' }, compact) : null,
        children)
    }

    /** Map the composer provider id onto a usage chip. Untracked routes stay on Command Code. */
    function usageKind(provider) {
      const id = String(provider || '').toLowerCase()
      if (id === 'xai' || id.includes('grok')) return 'grok'
      if (id.includes('vertex')) return 'vertex'
      if (id === 'openai-codex' || id === 'codex' || id.includes('chatgpt')) return 'chatgpt'
      return 'cc'
    }

    function useActiveKind(sessionId, resolveDirectories, useProjection) {
      const projected = typeof useProjection === 'function' ? useProjection('modelSelection') : null
      const [directoryProvider, setDirectoryProvider] = React.useState(null)
      React.useEffect(() => {
        const directories = typeof resolveDirectories === 'function' ? resolveDirectories() : null
        if (!directories || sessionId == null || sessionId === '') return undefined
        let directory
        try { directory = directories.directoryFor(sessionId) } catch { return undefined }
        const read = () => {
          const snap = directory.store.getSnapshot()
          const selection = snap.pending || snap.current
          const next = selection && selection.provider ? String(selection.provider) : null
          setDirectoryProvider((previous) => previous === next ? previous : next)
        }
        read()
        let unsubscribe = () => {}
        try {
          const dispose = directory.store.subscribe(read)
          if (typeof dispose === 'function') unsubscribe = dispose
        } catch { /* store may be absent */ }
        try {
          const pending = typeof directory.load === 'function' ? directory.load() : null
          if (pending && typeof pending.catch === 'function') {
            pending.catch(() => { /* catalog errors stay on the model picker */ })
          }
        } catch { /* subagent sessions have no model directory */ }
        return () => { unsubscribe() }
      }, [sessionId, resolveDirectories])
      const recorded = projected && (projected.next || projected.lastUsed)
      const provider = directoryProvider || (recorded && recorded.provider) || null
      return usageKind(provider)
    }

    function Skeleton({ label }) {
      return h('div', { className: 'duh-strip duh-skeleton', role: 'status', 'aria-label': label },
        h('span', { className: 'duh-provider' },
          h('span', { className: 'duh-pname' }, 'CC'),
          [0, 1, 2].map((index) => h('span', { className: 'duh-bar', key: index },
            h('span', { className: 'duh-track' }, h('span', { className: 'duh-fill duh-fillSkeleton', style: { width: '38%' } }))))))
    }

    function PopRow({ label, percent, detail }) {
      if (!Number.isFinite(percent)) return null
      const pct = clampPercent(percent)
      return h('div', { className: 'duh-popRow' },
        h('span', { className: 'duh-popLabel' }, label),
        h('span', { className: 'duh-popTrack' },
          h('span', {
            className: 'duh-fill',
            style: { width: `${pct}%`, backgroundColor: barColor(pct) },
          })),
        h('span', { className: 'duh-popValue' }, `${Math.round(pct)}%`),
        h('span', { className: 'duh-popDetail' }, detail))
    }

    function PopSection({ title, rows, note, notes, active = false }) {
      if (!title && !note && (!notes || notes.length === 0) && (!rows || rows.length === 0)) return null
      return h('div', {
        className: `duh-popSection${active ? ' duh-popSectionActive' : ''}`,
        'aria-current': active ? 'true' : undefined,
      },
        title ? h('div', { className: 'duh-popTitle' }, title) : null,
        note ? h('div', { className: 'duh-popNote' }, note) : null,
        (notes || []).map((line, index) => h('div', { className: 'duh-popNote', key: `note${index}` }, line)),
        (rows || []).map((row, index) => h(PopRow, { key: `row${index}`, ...row })))
    }

    function HoverUsage({ trigger, sections, t, busy = false }) {
      const [open, setOpen] = React.useState(false)
      const [rect, setRect] = React.useState(null)
      const [popoverId] = React.useState(() => `duh-popover-${++usagePopoverSeq}`)
      const ref = React.useRef(null)
      const closeTimer = React.useRef(undefined)
      const cancelClose = () => {
        if (closeTimer.current !== undefined) {
          clearTimeout(closeTimer.current)
          closeTimer.current = undefined
        }
      }
      const scheduleClose = () => {
        cancelClose()
        closeTimer.current = setTimeout(() => {
          if (ref.current && document.activeElement === ref.current) return
          setOpen(false)
        }, 180)
      }
      const show = () => {
        cancelClose()
        const el = ref.current
        if (el) {
          const r = el.getBoundingClientRect()
          setRect({ bottom: r.bottom, right: r.right })
        }
        setOpen(true)
      }
      React.useEffect(() => () => cancelClose(), [])
      React.useEffect(() => {
        if (!open) return undefined
        const close = (event) => {
          if (event.target instanceof Element && event.target.closest('.duh-popBody')) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          cancelClose()
          setOpen(false)
        }
        window.addEventListener('resize', close)
        window.addEventListener('scroll', close, true)
        window.addEventListener('keydown', onKeyDown)
        return () => {
          window.removeEventListener('resize', close)
          window.removeEventListener('scroll', close, true)
          window.removeEventListener('keydown', onKeyDown)
        }
      }, [open])
      const popWidth = Math.min(430, window.innerWidth - 16)
      const popRight = Math.min(
        Math.max(8, window.innerWidth - (rect ? rect.right : window.innerWidth - 8)),
        window.innerWidth - popWidth - 8,
      )
      const popover = open && rect
        ? ReactDOM.createPortal(
            h('div', {
              id: popoverId,
              className: 'duh-pop',
              role: 'tooltip',
              style: {
                top: `${rect.bottom + 8}px`,
                right: `${popRight}px`,
              },
              onMouseEnter: cancelClose,
              onMouseLeave: scheduleClose,
            },
              h('div', { className: 'duh-popBody' },
                h('div', { className: 'duh-popHeader' }, t('usageTitle')),
                sections.map((section, index) => h(PopSection, { key: index, ...section })))),
            document.body)
        : null
      return h('button', {
        type: 'button',
        ref,
        className: 'duh-trigger',
        onMouseEnter: show,
        onClick: show,
        onMouseLeave: scheduleClose,
        onFocus: show,
        onBlur: scheduleClose,
        'aria-describedby': open ? popoverId : undefined,
        'aria-busy': busy || undefined,
      }, trigger, popover)
    }

    function pulseBar() {
      return h('span', { className: 'duh-bar' },
        h('span', { className: 'duh-track' },
          h('span', { className: 'duh-fill duh-fillSkeleton', style: { width: '38%' } })))
    }

    function grokPeriodLabel(t, period) {
      if (period === 'weekly') return t('weekly')
      if (period === 'monthly') return t('monthly')
      return t('period')
    }

    function chatgptRows(t, data) {
      if (!data) return []
      return [data.primary, data.secondary].filter(win => Number.isFinite(win?.usedPercent)).map(win => {
        const seconds = win.limitWindowSeconds
        const label = seconds === 18000 ? t('fiveHour')
          : seconds === 604800 ? t('weekly')
          : durationText(seconds * 1000) || t('period')
        const percent = clampPercent(win.usedPercent)
        const reset = win.resetAt ?? (Number.isFinite(win.resetAfterSeconds)
          ? data.fetchedAt + win.resetAfterSeconds * 1000 : null)
        let detail = t('quotaLeft', { remaining: fmtNum(100 - percent) })
        if (reset > Date.now() && Number.isFinite(new Date(reset).getTime())) {
          const time = new Intl.DateTimeFormat(undefined, {
            month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
          }).format(reset)
          detail += ' · ' + t('resetsAt', { time })
        }
        return { label, percent, detail }
      })
    }

    function UsageStrip(props) {
      const t = translator(props.t)
      const state = useHeaderUsage()
      const kind = useActiveKind(props.sessionId, props.resolveDirectories, props.useProjection)
      const ccState = state.cc
      const report = ccState.data && ccState.data.ok ? ccState.data : null

      const detailOfWindow = (win) => {
        const base = t('windowDetail', {
          used: fmtNum(win.used),
          cap: fmtNum(win.cap),
          percent: fmtNum(win.percent),
        })
        const remaining = durationText(win.resetAt - Date.now())
        return remaining === null ? base : `${base} · ${t('resets', { time: remaining })}`
      }

      const ccTrigger = (() => {
        if (report === null) {
          if (ccState.phase === 'loading' && !ccState.data) return null
          return h(Provider, { name: 'CC' }, h('span', { className: 'duh-note' }, '—'))
        }
        const plan = report.plan && report.plan.name ? report.plan.name : null
        const windows = report.windows || {}
        const credits = report.credits
        const monthly = credits && credits.total > 0 && Number.isFinite(credits.percent)
          ? credits.percent
          : null
        const fiveHour = windows.fiveHour ? windows.fiveHour.percent : null
        const weekly = windows.weekly ? windows.weekly.percent : null
        const compact = Number.isFinite(fiveHour)
          ? `${t('fiveHour')} ${Math.round(clampPercent(fiveHour))}%`
          : Number.isFinite(weekly)
            ? `${t('weekly')} ${Math.round(clampPercent(weekly))}%`
            : monthly !== null
              ? `${t('monthly')} ${Math.round(clampPercent(monthly))}%`
              : null
        return h(Provider, { name: 'CC', plan, compact },
          h(Bar, { label: t('fiveHour'), percent: fiveHour }),
          h(Bar, { label: t('weekly'), percent: weekly }),
          h(Bar, { label: t('monthly'), percent: monthly, optional: true }))
      })()

      const grokTrigger = (() => {
        const grok = state.grok
        if (grok.status === 'ok') {
          const data = grok.data
          const periodLabel = grokPeriodLabel(t, data.period)
          const compact = Number.isFinite(data.usedPercent)
            ? `${periodLabel} ${Math.round(clampPercent(data.usedPercent))}%`
            : null
          return h(Provider, { name: t('grokName'), plan: data.plan || null, compact },
            h(Bar, { label: periodLabel, percent: data.usedPercent }))
        }
        if (grok.status === 'login-required') {
          return h(Provider, { name: t('grokName') }, h('span', { className: 'duh-note' }, t('loginRequired')))
        }
        if (grok.status === 'loading') return h(Provider, { name: t('grokName') }, pulseBar())
        return h(Provider, { name: t('grokName') }, h('span', { className: 'duh-note' }, t('unavailable')))
      })()

      const vertexTrigger = (() => {
        const vertex = state.vertex
        if (vertex.status === 'ok') {
          const data = vertex.data
          if (data.credit && Number.isFinite(data.credit.percent)) {
            const pct = Math.round(clampPercent(data.credit.percent))
            return h(Provider, {
              name: t('vertexName'),
              compact: `${t('credit')} ${pct}%`,
            }, h(Bar, { label: t('credit'), percent: data.credit.percent }))
          }
          if (data.hasData === false) {
            return h(Provider, { name: t('vertexName') }, h('span', { className: 'duh-note' }, t('vertexNoUsageShort')))
          }
          return h(Provider, { name: t('vertexName') },
            h('span', { className: 'duh-note' }, t('vertexTodayTokens', { tokens: fmtTokens(data.today.total) })))
        }
        if (vertex.status === 'loading') {
          return h(Provider, { name: t('vertexName') },
            h('span', { className: 'duh-sr' }, t('pending')), pulseBar())
        }
        if (vertex.status === 'no-credential') {
          return h(Provider, { name: t('vertexName') }, h('span', { className: 'duh-note' }, t('vertexNoCredentialShort')))
        }
        if (vertex.status === 'permission') {
          return h(Provider, { name: t('vertexName') }, h('span', { className: 'duh-note' }, t('vertexPermissionShort')))
        }
        return h(Provider, { name: t('vertexName') },
          h('span', { className: 'duh-note' }, '—'), h('span', { className: 'duh-sr' }, t('error')))
      })()

      const chatgpt = state.chatgpt
      const rows = chatgptRows(t, chatgpt.data)
      const chatgptNote = chatgpt.status === 'loading' ? t('pending')
        : ['login-required', 'no-credential'].includes(chatgpt.status) ? t('loginRequired')
        : chatgpt.status === 'ok' ? t('unavailable') : t('error')
      const compact = rows.map(row => `${row.label} ${Math.round(row.percent)}%`).join(' · ')
      const chatgptTrigger = h(Provider, { name: t('chatgptName'), compact },
        rows.length ? rows.map((row, key) => h(Bar, { key, label: row.label, percent: row.percent }))
          : chatgpt.status === 'loading' ? pulseBar()
          : h('span', { className: 'duh-note' }, chatgptNote))

      const activeTrigger = {
        cc: ccTrigger,
        grok: grokTrigger,
        vertex: vertexTrigger,
        chatgpt: chatgptTrigger,
      }[kind]
      const activeLoading = state[kind]?.status === 'loading'

      if (activeTrigger === null) return h(Skeleton, { label: t('loading') })

      const sections = []
      if (report === null) {
        const message = ccState.data && ccState.data.code === 'no-key' ? t('noKey') : t('error')
        sections.push({ title: t('commandCodeName'), note: message, active: kind === 'cc' })
      } else {
        const plan = report.plan && report.plan.name ? report.plan.name : null
        const windows = report.windows || {}
        const credits = report.credits
        const rows = []
        if (windows.fiveHour) rows.push({
          label: t('fiveHour'),
          percent: windows.fiveHour.percent,
          detail: detailOfWindow(windows.fiveHour),
        })
        if (windows.weekly) rows.push({
          label: t('weekly'),
          percent: windows.weekly.percent,
          detail: detailOfWindow(windows.weekly),
        })
        if (credits && credits.total > 0 && Number.isFinite(credits.percent)) rows.push({
          label: t('monthly'),
          percent: credits.percent,
          detail: t('monthlyDetail', {
            used: fmtNum(credits.used),
            total: fmtNum(credits.total),
            remaining: fmtNum(credits.remaining),
          }),
        })
        sections.push({
          title: `${t('commandCodeName')}${plan ? ` · ${plan}` : ''}`,
          rows,
          active: kind === 'cc',
        })
      }

      const chatgptSection = {
        title: t('chatgptName') + (chatgpt.data?.source === 'codex-cli' ? ' · Codex CLI' : ' · Codex'),
        rows,
        note: rows.length ? null : chatgptNote,
        active: kind === 'chatgpt',
      }
      if (chatgptSection.active) sections.unshift(chatgptSection)
      else sections.push(chatgptSection)

      const grok = state.grok
      if (grok.status === 'ok') {
        const data = grok.data
        const used = clampPercent(data.usedPercent)
        const remaining = Number.isFinite(data.remainingPercent)
          ? clampPercent(data.remainingPercent)
          : 100 - used
        const periodLabel = data.period === 'weekly'
          ? t('weekly')
          : data.period === 'monthly'
            ? t('monthly')
            : t('period')
        const reset = durationText(data.resetsAt - Date.now())
        const detail = t('quotaDetail', { used: fmtNum(used), remaining: fmtNum(remaining) })
          + (reset === null ? '' : ` · ${t('resets', { time: reset })}`)
        sections.push({
          title: `${t('grokName')}${data.plan ? ` · ${data.plan}` : ''}`,
          rows: [{ label: periodLabel, percent: used, detail }],
          active: kind === 'grok',
        })
      } else if (grok.status === 'login-required') {
        sections.push({ title: t('grokName'), note: t('loginRequired'), active: kind === 'grok' })
      } else if (grok.status === 'loading') {
        sections.push({ title: t('grokName'), note: t('pending'), active: kind === 'grok' })
      } else if (grok.status === 'error') {
        sections.push({ title: t('grokName'), note: t('error'), active: kind === 'grok' })
      } else {
        sections.push({ title: t('grokName'), note: t('unavailable'), active: kind === 'grok' })
      }

      const vertex = state.vertex
      if (vertex.status === 'ok') {
        const data = vertex.data
        const titleParts = [t('vertexName'), data.project, data.location].filter(Boolean)
        const rows = []
        if (data.credit && Number.isFinite(data.credit.percent)) {
          rows.push({
            label: t('credit'),
            percent: data.credit.percent,
            detail: t('vertexCreditDetail', {
              used: Math.round(data.credit.usedKrw).toLocaleString(),
              total: Math.round(data.credit.totalKrw).toLocaleString(),
              expires: data.credit.expiresAt,
            }),
          })
        }
        if (data.hasData === false && rows.length === 0) {
          sections.push({ title: titleParts.join(' · '), note: t('vertexNoUsage'), active: kind === 'vertex' })
        } else {
          const notes = data.hasData === false
            ? [t('vertexNoUsage')]
            : [
                t('vertexUsageLine', {
                  label: t('today'),
                  total: fmtTokens(data.today.total),
                  input: fmtTokens(data.today.input),
                  output: fmtTokens(data.today.output),
                }),
                t('vertexUsageLine', {
                  label: t('monthly'),
                  total: fmtTokens(data.month.total),
                  input: fmtTokens(data.month.input),
                  output: fmtTokens(data.month.output),
                }),
              ]
          sections.push({
            title: titleParts.join(' · '),
            rows,
            notes,
            active: kind === 'vertex',
          })
        }
      } else if (vertex.status === 'no-credential') {
        sections.push({ title: t('vertexName'), note: t('vertexNoCredential'), active: kind === 'vertex' })
      } else if (vertex.status === 'permission') {
        sections.push({ title: t('vertexName'), note: t('vertexPermission'), active: kind === 'vertex' })
      } else if (vertex.status === 'loading') {
        sections.push({ title: t('vertexName'), note: t('pending'), active: kind === 'vertex' })
      } else {
        sections.push({ title: t('vertexName'), note: t('error'), active: kind === 'vertex' })
      }

      return h(HoverUsage, { trigger: activeTrigger, sections, t, busy: activeLoading })
    }

    const css = `
.duh-trigger{position:relative;display:inline-flex;align-items:center;flex:none;min-width:0;padding:3px 8px;margin:-3px -8px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;cursor:pointer;transition:background .12s ease}
.duh-trigger:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.duh-trigger:focus-visible{outline:1px solid var(--dsw-alias-brand-primary,#5b7cfa);outline-offset:2px}
.duh-strip{display:flex;align-items:center;gap:10px;flex:none;min-width:0;height:24px;white-space:nowrap;font-family:inherit;font-size:11px;line-height:1;color:var(--dsw-alias-label-secondary,rgba(127,127,127,.85));font-variant-numeric:tabular-nums}
.duh-provider{display:inline-flex;align-items:center;gap:7px;flex:none;min-width:0}
.duh-pname{font-size:11px;font-weight:600;color:var(--dsw-alias-label-primary,inherit)}
.duh-plan{font-size:9px;font-weight:700;letter-spacing:.04em;padding:2px 4px;border-radius:4px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.14));color:var(--dsw-alias-label-secondary,inherit)}
.duh-bar{display:inline-flex;align-items:center;gap:4px;min-width:0;flex:none}
.duh-barLabel{font-size:10px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary,rgba(127,127,127,.75)))}
.duh-track{display:block;width:48px;height:6px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-secondary,rgba(127,127,127,.8)) 22%,transparent);overflow:hidden;flex:none}
.duh-fill{display:block;height:100%;min-width:1px;border-radius:999px;transition:width .4s ease}
.duh-barValue{font-size:10px;min-width:24px;text-align:right;color:var(--dsw-alias-label-secondary,inherit)}
.duh-note{font-size:10px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary,rgba(127,127,127,.75)))}
.duh-compact{display:none;font-size:10px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary,rgba(127,127,127,.75)));white-space:nowrap}
.duh-fillSkeleton{background:var(--dsw-alias-label-tertiary,rgba(127,127,127,.45));animation:duh-pulse 1.2s ease-in-out infinite}
.duh-skeleton .duh-track{background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.14))}
@keyframes duh-pulse{0%,100%{opacity:.35}50%{opacity:.8}}
.duh-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.duh-pop{position:fixed;z-index:4000;box-sizing:border-box;min-width:min(340px,calc(100vw - 16px));max-width:min(430px,calc(100vw - 16px));padding:12px 14px;border-radius:14px;background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-base,#1e1e2a));color:var(--dsw-alias-label-primary,inherit);border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));box-shadow:0 14px 36px rgba(0,0,0,.38);font-family:inherit;font-size:11px;line-height:1.35;white-space:normal;text-align:left;backdrop-filter:blur(14px)}
.duh-pop::before{content:"";position:absolute;left:0;right:0;top:-12px;height:12px}
.duh-popBody{max-height:calc(100vh - 128px);overflow-y:auto;overscroll-behavior:contain}
.duh-popHeader{font-size:10px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));margin-bottom:8px}
.duh-popSection + .duh-popSection{margin-top:10px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2))}
.duh-popTitle{font-size:11px;font-weight:600;color:var(--dsw-alias-label-primary,inherit);margin-bottom:6px}
.duh-popSectionActive .duh-popTitle{color:var(--dsw-alias-brand-primary,#5b7cfa)}
.duh-popRow{display:grid;grid-template-columns:54px 86px 36px minmax(0,1fr);align-items:center;gap:8px;min-height:20px}
.duh-popLabel{font-size:10.5px;color:var(--dsw-alias-label-secondary,inherit);white-space:nowrap}
.duh-popTrack{display:block;height:6px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-secondary,rgba(127,127,127,.8)) 22%,transparent);overflow:hidden}
.duh-popValue{font-size:10.5px;font-variant-numeric:tabular-nums;text-align:right;color:var(--dsw-alias-label-secondary,inherit)}
.duh-popDetail{font-size:10px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary,inherit));overflow-wrap:anywhere}
.duh-popNote{font-size:10.5px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary,inherit))}
.duh-popNote + .duh-popNote{margin-top:3px}
@container (max-width: 560px){.duh-barLabel,.duh-barValue{display:none}}
@container (max-width: 430px){.duh-trigger .duh-provider > .duh-bar{display:none}.duh-compact{display:inline}}
`

    return {
      inject: ['slots', 'locale', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en, ko }), 'dsh-usage-header: dictionaries')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.plugin = '@local/dsh-usage-header'
          style.dataset.pluginCss = 'dsh-usage-header'
          style.textContent = css
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'dsh-usage-header: styles')
        const translate = ctx.locale.bind(NS)
        const resolveDirectories = () => ctx.get('modelDirectories')
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'usage-header',
          order: 10,
          locale: NS,
          inject: () => ({ t: translate, resolveDirectories }),
        }, UsageStrip))
      },
    }
  },
})
