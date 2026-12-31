import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { strToU8, zipSync } from 'fflate'
import readXlsxFile from 'read-excel-file/browser'
import './App.css'

type Phase = {
  id: number
  study_plan_id: number
  name: string
  description?: string
  order_index: number
  color: string
  sessions_count?: number
}

type Session = {
  id: number
  study_plan_id: number
  study_phase_id: number | null
  study_material_id: number | null
  scheduled_date: string
  duration_minutes: number
  topic: string
  focus?: string
  goal?: string
  activities?: string
  exercises?: string
  notes?: string
  checklist?: SessionChecklistItem[] | null
  status: 'pending' | 'not_completed' | 'completed'
  elapsed_seconds: number
  timer_started_at: string | null
  phase?: Phase
  material?: Material
  materials?: Material[]
}

type SessionChecklistItem = {
  id: string
  text: string
  completed: boolean
}

type Material = {
  id: number
  study_plan_id: number
  study_phase_id: number | null
  title: string
  url: string
  kind: string
  phase?: Phase
}

type Plan = {
  id: number
  name: string
  period_start: string
  period_end: string
  schedule: Record<string, number>
  phases: Phase[]
  sessions: Session[]
  materials: Material[]
}

type PlannerData = {
  plans: Plan[]
  sessions: Session[]
  phases: Phase[]
  materials: Material[]
}

type View = 'Visão geral' | 'Planos' | 'Sessões' | 'Fases' | 'Materiais'
type ModalKind = 'plan' | 'session' | 'sessionImport' | 'phase' | 'phaseImport' | 'material' | 'materialImport'
type IconName = 'dashboard' | 'calendar' | 'clock' | 'layers' | 'book' | 'sparkles' | 'more' | 'refresh' | 'plus' | 'check' | 'trend' | 'external' | 'download' | 'close' | 'arrow' | 'chevron' | 'trash' | 'edit'
type SessionImportRow = {
  scheduled_date: string
  duration_minutes: number
  topic: string
  focus: string
  study_phase_id: number | null
  goal: string
  activities: string
  study_material_id: number | null
  notes: string | null
}
type MaterialImportRow = { title: string; url: string }

const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const views: { label: View; icon: IconName }[] = [
  { label: 'Visão geral', icon: 'dashboard' },
  { label: 'Planos', icon: 'layers' },
  { label: 'Fases', icon: 'layers' },
  { label: 'Materiais', icon: 'book' },
  { label: 'Sessões', icon: 'clock' },
]

function Icon({ name, className }: { name: IconName; className?: string }) {
  let drawing: ReactNode

  switch (name) {
    case 'dashboard':
      drawing = <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>
      break
    case 'calendar':
      drawing = <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>
      break
    case 'clock':
      drawing = <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>
      break
    case 'layers':
      drawing = <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>
      break
    case 'book':
      drawing = <><path d="M12 7v14" /><path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H12v18H5.5A2.5 2.5 0 0 1 3 18.5v-13Z" /><path d="M21 5.5A2.5 2.5 0 0 0 18.5 3H12v18h6.5a2.5 2.5 0 0 0 2.5-2.5v-13Z" /></>
      break
    case 'sparkles':
      drawing = <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>
      break
    case 'more':
      drawing = <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>
      break
    case 'refresh':
      drawing = <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9A7 7 0 0 1 17 5l3 2M18.4 15A7 7 0 0 1 7 19l-3-2" /></>
      break
    case 'plus':
      drawing = <path d="M12 5v14M5 12h14" />
      break
    case 'check':
      drawing = <path d="m5 12 4 4L19 6" />
      break
    case 'trend':
      drawing = <><path d="m3 17 6-6 4 4 8-8" /><path d="M15 7h6v6" /></>
      break
    case 'external':
      drawing = <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" /></>
      break
    case 'download':
      drawing = <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" /></>
      break
    case 'close':
      drawing = <path d="m18 6-12 12M6 6l12 12" />
      break
    case 'arrow':
      drawing = <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>
      break
    case 'chevron':
      drawing = <path d="m6 9 6 6 6-6" />
      break
    case 'trash':
      drawing = <><path d="M3 6h18M8 6V4h8v2m3 0-.9 14H5.9L5 6m4 4v6m6-6v6" /></>
      break
    case 'edit':
      drawing = <><path d="m16 4 4 4M4 20l4-.8L19.4 7.8a2.1 2.1 0 0 0-3-3L5 16.2 4 20Z" /><path d="M13.5 6.5 17.5 10.5" /></>
      break
  }

  return <svg className={`ui-icon${className ? ` ${className}` : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawing}</svg>
}

function getWeekDays(today: Date) {
  const monday = new Date(today)
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7))
  return weekdays.map((label, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    return { label, date, key: dateKey(date) }
  })
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers)
  if (!(options?.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const response = await fetch(url, {
    ...options,
    headers,
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const message = body?.message ?? body?.errors
    throw new Error(typeof message === 'string' ? message : `Não foi possível concluir a solicitação (${response.status}).`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

async function fetchPlannerData(): Promise<PlannerData> {
  const [plans, sessions, phases, materials] = await Promise.all([
    request<Plan[]>('/api/plans'),
    request<Session[]>('/api/sessions'),
    request<Phase[]>('/api/phases'),
    request<Material[]>('/api/materials'),
  ])
  return { plans, sessions, phases, materials }
}

function dateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function downloadExcelTemplate(filename: string, sheetName: string, headers: string[]) {
  const headerCells = headers.map((header, index) => `<c r="${String.fromCharCode(65 + index)}1" t="inlineStr"><is><t>${header}</t></is></c>`).join('')
  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1">${headerCells}</row></sheetData></worksheet>`
  const workbook = zipSync({
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    'xl/worksheets/sheet1.xml': strToU8(worksheetXml),
  })
  const blob = new Blob([workbook], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const downloadUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = downloadUrl
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0)
}

function downloadPhaseTemplate() {
  downloadExcelTemplate('modelo-fases.xlsx', 'Fases', ['Nome da fase', 'Descrição'])
}

function downloadSessionTemplate() {
  downloadExcelTemplate('modelo-sessoes.xlsx', 'Sessões', [
    'Tema da sessão',
    'Data',
    'Duração (minutos)',
    'Foco / matéria',
    'Fase',
    'Meta',
    'Atividades',
    'Material',
  ])
}

function downloadMaterialTemplate() {
  downloadExcelTemplate('modelo-materiais.xlsx', 'Materiais', ['Nome do material', 'Link'])
}

function normalizeSpreadsheetHeader(value: unknown) {
  return String(value ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
}

async function parsePhaseSpreadsheet(file: File) {
  const sheets = await readXlsxFile(file)
  const rows = sheets[0]?.data
  if (!rows?.length) throw new Error('A planilha está vazia ou não contém uma aba válida.')

  const headers = rows[0].map(normalizeSpreadsheetHeader)
  const nameIndex = headers.indexOf('nome da fase')
  const descriptionIndex = headers.indexOf('descricao')
  if (nameIndex < 0) throw new Error('A planilha precisa ter a coluna "Nome da fase".')

  const phases = rows.slice(1).flatMap((row, index) => {
    const name = String(row[nameIndex] ?? '').trim()
    const description = descriptionIndex < 0 ? '' : String(row[descriptionIndex] ?? '').trim()
    if (!name && !description) return []
    if (!name) throw new Error(`Informe o nome da fase na linha ${index + 2}.`)
    return [{ name, description }]
  })
  if (!phases.length) throw new Error('A planilha não contém fases para importar.')
  return phases
}

async function parseMaterialSpreadsheet(file: File): Promise<MaterialImportRow[]> {
  const sheets = await readXlsxFile(file)
  const rows = sheets[0]?.data
  if (!rows?.length) throw new Error('A planilha está vazia ou não contém uma aba válida.')

  const headers = rows[0].map(normalizeSpreadsheetHeader)
  const titleIndex = headers.indexOf('nome do material')
  const urlIndex = headers.indexOf('link')
  if (titleIndex < 0 || urlIndex < 0) {
    throw new Error('A planilha precisa ter as colunas "Nome do material" e "Link".')
  }

  const importedMaterials: MaterialImportRow[] = rows.slice(1).flatMap((row, index) => {
    const rowNumber = index + 2
    const title = String(row[titleIndex] ?? '').trim()
    const url = String(row[urlIndex] ?? '').trim()
    if (!title && !url) return []
    if (!title) throw new Error(`Informe o nome do material na linha ${rowNumber}.`)
    if (!url) throw new Error(`Informe o link na linha ${rowNumber}.`)
    try {
      const parsedUrl = new URL(url)
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') throw new Error()
    } catch {
      throw new Error(`Informe um link válido na linha ${rowNumber}.`)
    }
    return [{ title, url }]
  })
  if (!importedMaterials.length) throw new Error('A planilha não contém materiais para importar.')
  return importedMaterials
}

function parseSpreadsheetDate(value: unknown, rowNumber: number) {
  let year: number
  let month: number
  let day: number

  if (value instanceof Date && Number.isFinite(value.getTime())) {
    year = value.getUTCFullYear()
    month = value.getUTCMonth() + 1
    day = value.getUTCDate()
  } else if (typeof value === 'number' && Number.isFinite(value)) {
    const excelDate = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000)
    year = excelDate.getUTCFullYear()
    month = excelDate.getUTCMonth() + 1
    day = excelDate.getUTCDate()
  } else {
    const text = String(value ?? '').trim()
    const isoDate = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
    const brazilianDate = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (isoDate) {
      year = Number(isoDate[1])
      month = Number(isoDate[2])
      day = Number(isoDate[3])
    } else if (brazilianDate) {
      day = Number(brazilianDate[1])
      month = Number(brazilianDate[2])
      year = Number(brazilianDate[3])
    } else {
      throw new Error(`Informe uma data válida na linha ${rowNumber} (use DD/MM/AAAA ou AAAA-MM-DD).`)
    }
  }

  const checkedDate = new Date(Date.UTC(year, month - 1, day))
  if (checkedDate.getUTCFullYear() !== year || checkedDate.getUTCMonth() !== month - 1 || checkedDate.getUTCDate() !== day) {
    throw new Error(`Informe uma data válida na linha ${rowNumber} (use DD/MM/AAAA ou AAAA-MM-DD).`)
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

async function parseSessionSpreadsheet(file: File, planId: number, phases: Phase[], materials: Material[]) {
  const sheets = await readXlsxFile(file)
  const rows = sheets[0]?.data
  if (!rows?.length) throw new Error('A planilha está vazia ou não contém uma aba válida.')

  const headers = rows[0].map(normalizeSpreadsheetHeader)
  const topicIndex = headers.indexOf('tema da sessao')
  const dateIndex = headers.indexOf('data')
  const durationIndex = headers.indexOf('duracao (minutos)')
  if (topicIndex < 0 || dateIndex < 0 || durationIndex < 0) {
    throw new Error('A planilha precisa ter as colunas "Tema da sessão", "Data" e "Duração (minutos)".')
  }

  const columnIndex = (name: string) => headers.indexOf(normalizeSpreadsheetHeader(name))
  const focusIndex = columnIndex('Foco / matéria')
  const phaseIndex = columnIndex('Fase')
  const goalIndex = columnIndex('Meta')
  const activitiesIndex = columnIndex('Atividades')
  const materialIndex = columnIndex('Material')
  const planPhases = phases.filter((phase) => phase.study_plan_id === planId)
  const planMaterials = materials.filter((material) => material.study_plan_id === planId)
  const resolveReference = <T extends { id: number; name?: string; title?: string }>(
    label: string,
    value: string,
    items: T[],
    rowNumber: number,
  ) => {
    if (!value) return null
    const matches = items.filter((item) => normalizeSpreadsheetHeader(item.name ?? item.title) === normalizeSpreadsheetHeader(value))
    if (matches.length === 0) throw new Error(`${label} "${value}" não encontrado no plano selecionado (linha ${rowNumber}).`)
    if (matches.length > 1) throw new Error(`${label} "${value}" aparece mais de uma vez no plano selecionado (linha ${rowNumber}).`)
    return matches[0].id
  }
  const cellText = (row: unknown[], index: number) => index < 0 ? '' : String(row[index] ?? '').trim()

  const sessions: SessionImportRow[] = rows.slice(1).flatMap((row, index) => {
    const rowNumber = index + 2
    if (!row.some((cell) => String(cell ?? '').trim())) return []

    const topic = cellText(row, topicIndex)
    if (!topic) throw new Error(`Informe o tema da sessão na linha ${rowNumber}.`)

    const durationValue = row[durationIndex]
    const duration = typeof durationValue === 'number' ? durationValue : Number(String(durationValue ?? '').trim())
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
      throw new Error(`Informe uma duração inteira entre 1 e 1440 minutos na linha ${rowNumber}.`)
    }

    const phaseName = cellText(row, phaseIndex)
    const materialName = cellText(row, materialIndex)
    const matchingMaterials = materialName
      ? planMaterials.filter((material) => normalizeSpreadsheetHeader(material.title) === normalizeSpreadsheetHeader(materialName))
      : []
    return [{
      scheduled_date: parseSpreadsheetDate(row[dateIndex], rowNumber),
      duration_minutes: duration,
      topic,
      focus: cellText(row, focusIndex),
      study_phase_id: resolveReference('Fase', phaseName, planPhases, rowNumber),
      goal: cellText(row, goalIndex),
      activities: cellText(row, activitiesIndex),
      study_material_id: matchingMaterials.length === 1 ? matchingMaterials[0].id : null,
      notes: materialName && matchingMaterials.length !== 1 ? materialName : null,
    }]
  })

  if (!sessions.length) throw new Error('A planilha não contém sessões para importar.')
  return sessions
}

function formatDate(dateString: string, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('pt-BR', options).format(new Date(`${dateString.slice(0, 10)}T12:00:00`))
}

function isOverdue(session: Session, today: Date) {
  return session.status !== 'completed' && session.scheduled_date.slice(0, 10) < dateKey(today)
}

function sessionStatusLabel(session: Session) {
  if (session.status === 'completed') return 'Concluído'
  if (session.status === 'not_completed') return 'Não finalizado'
  return 'Pendente'
}

function formatElapsedTime(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = seconds % 60
  return [hours, minutes, remainingSeconds].map((part) => String(part).padStart(2, '0')).join(':')
}

function getElapsedSeconds(session: Session, now: number) {
  const startedAt = session.timer_started_at ? new Date(session.timer_started_at).getTime() : 0
  return session.elapsed_seconds + (session.timer_started_at && Number.isFinite(startedAt) ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0)
}

function App() {
  const [view, setView] = useState<View>('Visão geral')
  const [modal, setModal] = useState<ModalKind | null>(null)
  const [editingSession, setEditingSession] = useState<Session | null>(null)
  const [viewingSession, setViewingSession] = useState<Session | null>(null)
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null)
  const [editingPhase, setEditingPhase] = useState<Phase | null>(null)
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null)
  const [calendarWeekOffset, setCalendarWeekOffset] = useState(0)
  const [plans, setPlans] = useState<Plan[]>([])
  const [selectedPlanIds, setSelectedPlanIds] = useState<number[] | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [phases, setPhases] = useState<Phase[]>([])
  const [materials, setMaterials] = useState<Material[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [replanning, setReplanning] = useState(false)
  const [deletingPlanId, setDeletingPlanId] = useState<number | null>(null)
  const [deletingSessions, setDeletingSessions] = useState(false)
  const [deletingPhaseId, setDeletingPhaseId] = useState<number | null>(null)
  const [deletingMaterialId, setDeletingMaterialId] = useState<number | null>(null)
  const [backupLoading, setBackupLoading] = useState(false)
  const [today] = useState(() => new Date())
  const [clockNow, setClockNow] = useState(() => Date.now())

  const applyData = useCallback((data: PlannerData) => {
    setPlans(data.plans)
    setSessions(data.sessions)
    setPhases(data.phases)
    setMaterials(data.materials)
  }, [])

  const loadData = useCallback(async () => {
    try {
      const data = await fetchPlannerData()
      setError('')
      applyData(data)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Erro ao carregar os dados.')
    } finally {
      setLoading(false)
    }
  }, [applyData])

  useEffect(() => {
    let active = true
    void fetchPlannerData()
      .then((data) => {
        if (!active) return
        setError('')
        applyData(data)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Erro ao carregar os dados.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [applyData])

  const selectedPlans = selectedPlanIds === null ? plans : plans.filter((plan) => selectedPlanIds.includes(plan.id))
  const activeTimerSession = sessions.find((session) => session.timer_started_at !== null)
  const selectedPlanIdSet = new Set(selectedPlans.map((plan) => plan.id))
  const plan = selectedPlans.length === 1 ? selectedPlans[0] : null
  const calendarWeekAnchor = new Date(today)
  calendarWeekAnchor.setDate(today.getDate() + calendarWeekOffset * 7)
  const calendarWeekDays = getWeekDays(calendarWeekAnchor)
  const calendarWeekRange = `${formatDate(calendarWeekDays[0].key, { day: 'numeric', month: 'short' })} – ${formatDate(calendarWeekDays[6].key, { day: 'numeric', month: 'short', year: 'numeric' })}`
  const planSessions = sessions.filter((session) => selectedPlanIdSet.has(session.study_plan_id))
  const planPhases = phases.filter((phase) => selectedPlanIdSet.has(phase.study_plan_id))
  const planMaterials = materials.filter((material) => selectedPlanIdSet.has(material.study_plan_id))
  const completedSessions = planSessions.filter((session) => session.status === 'completed')
  const completedMinutes = completedSessions.reduce((sum, session) => sum + session.duration_minutes, 0)
  const plannedMinutes = planSessions.reduce((sum, session) => sum + session.duration_minutes, 0)
  const stats = {
    sessions: planSessions.length,
    completed_sessions: completedSessions.length,
    pending_sessions: planSessions.filter((session) => session.status === 'pending').length,
    progress: planSessions.length ? Math.round(completedSessions.length / planSessions.length * 100) : 0,
    completed_hours: Math.round(completedMinutes / 6) / 10,
    remaining_hours: Math.round(Math.max(0, plannedMinutes - completedMinutes) / 6) / 10,
    weekly_hours: selectedPlans.reduce((sum, selectedPlan) => sum + Object.values(selectedPlan.schedule ?? {}).reduce((hours, dailyHours) => hours + Number(dailyHours), 0), 0),
  }
  const periodStart = selectedPlans.reduce((start, selectedPlan) => selectedPlan.period_start < start ? selectedPlan.period_start : start, selectedPlans[0]?.period_start ?? '')
  const periodEnd = selectedPlans.reduce((end, selectedPlan) => selectedPlan.period_end > end ? selectedPlan.period_end : end, selectedPlans[0]?.period_end ?? '')
  const planBannerTitle = plan?.name ?? (selectedPlanIds === null ? 'Todos os planos' : `${selectedPlans.length} planos selecionados`)
  const planBannerPeriod = plan
    ? `${formatDate(plan.period_start, { day: 'numeric', month: 'short' })} – ${formatDate(plan.period_end, { day: 'numeric', month: 'short', year: 'numeric' })}`
    : selectedPlans.length
      ? `${formatDate(periodStart, { day: 'numeric', month: 'short' })} – ${formatDate(periodEnd, { day: 'numeric', month: 'short', year: 'numeric' })}`
      : 'Selecione ao menos um plano para ver os dados.'

  useEffect(() => {
    if (!activeTimerSession) return
    const interval = window.setInterval(() => setClockNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [activeTimerSession])
  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!modal) return
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const targetPlan = editingPhase
      ? plans.find((item) => item.id === editingPhase.study_plan_id)
      : editingMaterial
      ? plans.find((item) => item.id === editingMaterial.study_plan_id)
      : editingSession
        ? plans.find((item) => item.id === editingSession.study_plan_id)
      : selectedPlans.find((selectedPlan) => selectedPlan.id === Number(value('study_plan_id'))) ?? plan
    let url = ''
    let method = 'POST'
    let payload: Record<string, unknown> = {}

    if (modal === 'plan') {
      const schedule = Object.fromEntries(weekdays.map((day) => [day, Number(value(`schedule_${day}`) || 0)]))
      payload = { name: value('name'), period_start: value('period_start'), period_end: value('period_end'), schedule }
      url = editingPlan ? `/api/plans/${editingPlan.id}` : '/api/plans'
      if (editingPlan) method = 'PATCH'
    } else if (modal === 'session' && targetPlan) {
      payload = {
        study_plan_id: targetPlan.id,
        study_phase_id: value('study_phase_id') ? Number(value('study_phase_id')) : null,
        scheduled_date: value('scheduled_date'),
        duration_minutes: Number(value('duration_minutes')),
        topic: value('topic'),
        focus: value('focus'),
        goal: value('goal'),
        activities: value('activities'),
        material_ids: form.getAll('material_ids').map((id) => Number(id)),
        study_material_id: form.getAll('material_ids').length ? Number(form.getAll('material_ids')[0]) : null,
      }
      url = editingSession ? `/api/sessions/${editingSession.id}` : '/api/sessions'
      if (editingSession) method = 'PATCH'
    } else if (modal === 'phase' && targetPlan) {
      payload = editingPhase
        ? { name: value('name'), description: value('description'), color: value('color') || '#7667e8' }
        : {
            study_plan_id: targetPlan.id,
            name: value('name'),
            description: value('description'),
            order_index: phases.filter((phase) => phase.study_plan_id === targetPlan.id).length + 1,
            color: value('color') || '#7667e8',
          }
      url = editingPhase ? `/api/phases/${editingPhase.id}` : '/api/phases'
      if (editingPhase) method = 'PATCH'
    } else if (modal === 'phaseImport' && targetPlan) {
      url = '/api/phases/import'
    } else if (modal === 'sessionImport' && targetPlan) {
      url = '/api/sessions/import'
    } else if (modal === 'materialImport' && targetPlan) {
      url = '/api/materials/import'
    } else if (modal === 'material' && targetPlan) {
      url = editingMaterial ? `/api/materials/${editingMaterial.id}` : '/api/materials'
      if (editingMaterial) {
        method = 'POST'
        form.append('_method', 'PATCH')
      }
    }

    setSaving(true)
    setError('')
    try {
      let noticeMessage = 'Cadastro realizado com sucesso.'
      if (modal === 'phaseImport') {
        if (!targetPlan) throw new Error('Selecione um plano para importar as fases.')
        const file = form.get('file')
        if (!(file instanceof File) || file.size === 0) throw new Error('Selecione uma planilha Excel.')
        const importedPhases = await parsePhaseSpreadsheet(file)
        const result = await request<{ created: number }>(url, {
          method,
          body: JSON.stringify({ study_plan_id: targetPlan.id, phases: importedPhases }),
        })
        noticeMessage = `${result.created} ${result.created === 1 ? 'fase importada' : 'fases importadas'} com sucesso.`
      } else if (modal === 'sessionImport') {
        if (!targetPlan) throw new Error('Selecione um plano para importar as sessões.')
        const file = form.get('file')
        if (!(file instanceof File) || file.size === 0) throw new Error('Selecione uma planilha Excel.')
        const importedSessions = await parseSessionSpreadsheet(file, targetPlan.id, phases, materials)
        const result = await request<{ created: number }>(url, {
          method,
          body: JSON.stringify({ study_plan_id: targetPlan.id, sessions: importedSessions }),
        })
        noticeMessage = `${result.created} ${result.created === 1 ? 'sessão importada' : 'sessões importadas'} com sucesso.`
      } else if (modal === 'materialImport') {
        if (!targetPlan) throw new Error('Selecione um plano para importar os materiais.')
        const file = form.get('file')
        if (!(file instanceof File) || file.size === 0) throw new Error('Selecione uma planilha Excel.')
        const importedMaterials = await parseMaterialSpreadsheet(file)
        const result = await request<{ created: number }>(url, {
          method,
          body: JSON.stringify({ study_plan_id: targetPlan.id, materials: importedMaterials }),
        })
        noticeMessage = `${result.created} ${result.created === 1 ? 'material importado' : 'materiais importados'} com sucesso.`
      } else {
        const body = modal === 'material' ? form : JSON.stringify(payload)
        const saved = await request<{ id: number }>(url, { method, body })
        if (modal === 'plan') setSelectedPlanIds([saved.id])
        noticeMessage = editingSession
          ? 'Sessão atualizada com sucesso.'
          : editingPlan
            ? 'Plano atualizado com sucesso.'
            : editingPhase
              ? 'Fase atualizada com sucesso.'
              : editingMaterial
                ? 'Material atualizado com sucesso.'
                : noticeMessage
      }
      setModal(null)
      setEditingSession(null)
      setEditingPlan(null)
      setEditingPhase(null)
      setEditingMaterial(null)
      setNotice(noticeMessage)
      window.setTimeout(() => setNotice(''), 3000)
      await loadData()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Não foi possível salvar.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleSession(session: Session) {
    setError('')
    try {
      await request(`/api/sessions/${session.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: session.status === 'completed' ? 'pending' : 'completed' }),
      })
      await loadData()
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Não foi possível atualizar a sessão.')
    }
  }

  function updateSessionFromDetails(updatedSession: Session) {
    setSessions((current) => current.map((session) => session.id === updatedSession.id ? updatedSession : session))
    setViewingSession(updatedSession)
    setClockNow(Date.now())
  }

  async function replanPendingSessions() {
    const planNames = selectedPlans.map((selectedPlan) => selectedPlan.name).join(', ')
    const confirmed = window.confirm(
      `Redistribuir todas as sessões pendentes de ${planNames} a partir de hoje? Elas serão organizadas nos dias planejados, considerando as horas disponíveis. Sessões concluídas e não finalizadas não serão movidas.`,
    )
    if (!confirmed) return

    setReplanning(true)
    setError('')
    try {
      const result = await request<{ updated: number; pending: number }>('/api/sessions/replan', {
        method: 'POST',
        body: JSON.stringify({ plan_ids: selectedPlans.map((selectedPlan) => selectedPlan.id) }),
      })
      setNotice(result.pending === 0
        ? 'Não há sessões pendentes para replanejar.'
        : result.updated === 0
          ? 'As sessões pendentes já estão nos dias planejados.'
          : `${result.updated} ${result.updated === 1 ? 'sessão replanejada' : 'sessões replanejadas'} com sucesso.`)
      window.setTimeout(() => setNotice(''), 3000)
      await loadData()
    } catch (replanError) {
      setError(replanError instanceof Error ? replanError.message : 'Não foi possível replanejar as sessões.')
    } finally {
      setReplanning(false)
    }
  }

  async function deletePlan(planToDelete: Plan) {
    const confirmed = window.confirm(
      `Excluir o plano "${planToDelete.name}"? Todas as sessões, fases e materiais vinculados também serão excluídos. Esta ação não pode ser desfeita.`,
    )
    if (!confirmed) return

    setDeletingPlanId(planToDelete.id)
    setError('')
    try {
      await request<void>(`/api/plans/${planToDelete.id}`, { method: 'DELETE' })
      setSelectedPlanIds((current) => {
        if (current === null) return null
        const updated = current.filter((id) => id !== planToDelete.id)
        return current.includes(planToDelete.id) && updated.length === 0 ? null : updated
      })
      setNotice('Plano excluído com sucesso.')
      window.setTimeout(() => setNotice(''), 3000)
      await loadData()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir o plano.')
    } finally {
      setDeletingPlanId(null)
    }
  }

  async function deleteSessions() {
    if (selectedPlans.length === 0) return
    const planNames = selectedPlans.map((selectedPlan) => selectedPlan.name).join(', ')
    const confirmed = window.confirm(
      `Excluir todas as sessões dos planos selecionados (${planNames})? Fases, materiais e planos serão mantidos. Esta ação não pode ser desfeita.`,
    )
    if (!confirmed) return

    setDeletingSessions(true)
    setError('')
    try {
      const result = await request<{ deleted: number }>('/api/sessions', {
        method: 'DELETE',
        body: JSON.stringify({ plan_ids: selectedPlans.map((selectedPlan) => selectedPlan.id) }),
      })
      setViewingSession(null)
      setNotice(result.deleted === 0
        ? 'Não havia sessões para excluir nos planos selecionados.'
        : `${result.deleted} ${result.deleted === 1 ? 'sessão excluída' : 'sessões excluídas'} com sucesso.`)
      window.setTimeout(() => setNotice(''), 3000)
      await loadData()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir as sessões.')
    } finally {
      setDeletingSessions(false)
    }
  }

  async function deleteMaterial(material: Material) {
    const confirmed = window.confirm(
      `Excluir o material "${material.title}"? Ele também será removido de todas as sessões relacionadas. Esta ação não pode ser desfeita.`,
    )
    if (!confirmed) return

    setDeletingMaterialId(material.id)
    setError('')
    try {
      await request<void>(`/api/materials/${material.id}`, { method: 'DELETE' })
      setNotice('Material excluído com sucesso.')
      window.setTimeout(() => setNotice(''), 3000)
      await loadData()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir o material.')
    } finally {
      setDeletingMaterialId(null)
    }
  }

  async function deletePhase(phase: Phase) {
    const confirmed = window.confirm(
      `Excluir a fase "${phase.name}"? Sessões e materiais permanecem, mas perderão o vínculo com esta fase. Esta ação não pode ser desfeita.`,
    )
    if (!confirmed) return

    setDeletingPhaseId(phase.id)
    setError('')
    try {
      await request<void>(`/api/phases/${phase.id}`, { method: 'DELETE' })
      setNotice('Fase excluída com sucesso.')
      window.setTimeout(() => setNotice(''), 3000)
      await loadData()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir a fase.')
    } finally {
      setDeletingPhaseId(null)
    }
  }

  async function downloadDatabaseBackup() {
    setBackupLoading(true)
    setError('')
    try {
      const response = await fetch('/api/backup', { headers: { Accept: 'application/json' } })
      if (!response.ok) {
        const body = response.headers.get('content-type')?.includes('application/json')
          ? await response.json() as { message?: unknown }
          : null
        throw new Error(typeof body?.message === 'string' ? body.message : `Não foi possível gerar o backup (${response.status}).`)
      }

      const blob = await response.blob()
      if (blob.size === 0) throw new Error('O arquivo de backup recebido está vazio.')

      const contentDisposition = response.headers.get('content-disposition') ?? ''
      const filename = contentDisposition.match(/filename="?([^";]+)"?/i)?.[1] ?? 'estudioso-backup.dump'
      const downloadUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = downloadUrl
      link.download = filename
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
      setNotice('Backup do banco baixado com sucesso.')
      window.setTimeout(() => setNotice(''), 3000)
    } catch (backupError) {
      setError(backupError instanceof Error ? backupError.message : 'Não foi possível gerar o backup.')
    } finally {
      setBackupLoading(false)
    }
  }

  function openModal(kind: ModalKind) {
    if (kind !== 'plan' && selectedPlans.length === 0) {
      setError('Selecione ao menos um plano para adicionar este item.')
      return
    }
    setError('')
    setEditingSession(null)
    setEditingPlan(null)
    setEditingPhase(null)
    setEditingMaterial(null)
    setModal(kind)
  }

  function openEditPlan(planToEdit: Plan) {
    setError('')
    setEditingSession(null)
    setEditingPhase(null)
    setEditingMaterial(null)
    setEditingPlan(planToEdit)
    setModal('plan')
  }

  function openEditSession(session: Session) {
    setError('')
    setEditingSession(session)
    setEditingPlan(null)
    setEditingPhase(null)
    setEditingMaterial(null)
    setModal('session')
  }

  function openEditPhase(phase: Phase) {
    setError('')
    setEditingSession(null)
    setEditingPlan(null)
    setEditingPhase(phase)
    setEditingMaterial(null)
    setModal('phase')
  }

  function openEditMaterial(material: Material) {
    setError('')
    setEditingSession(null)
    setEditingPlan(null)
    setEditingPhase(null)
    setEditingMaterial(material)
    setModal('material')
  }

  function closeModal() {
    setModal(null)
    setEditingSession(null)
    setEditingPlan(null)
    setEditingPhase(null)
    setEditingMaterial(null)
  }

  const planFilterLabel = selectedPlanIds === null
    ? 'Todos os planos'
    : selectedPlans.length === 0
      ? 'Nenhum plano selecionado'
      : selectedPlans.length === 1
        ? selectedPlans[0].name
        : `${selectedPlans.length} planos selecionados`

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark">e</span>
          <span>estudioso<span className="brand-dot">.</span></span>
        </a>
        <div className="workspace-label">ESPAÇO DE ESTUDO</div>
        <nav className="main-nav" aria-label="Navegação principal">
          {views.map((item) => (
            <div className="nav-group" key={item.label}>
              <button
                className={`nav-item ${view === item.label ? 'active' : ''}`}
                onClick={() => { setViewingSession(null); setView(item.label) }}
              >
                <span className="nav-icon"><Icon name={item.icon} /></span>
                {item.label}
                {item.label === 'Sessões' && <span className="nav-count">{planSessions.length}</span>}
              </button>
            </div>
          ))}
          <button className="nav-item backup-nav-item" type="button" disabled={backupLoading} aria-busy={backupLoading} title="Baixar backup do banco de dados" onClick={() => void downloadDatabaseBackup()}>
            <span className="nav-icon"><Icon name="download" /></span>
            {backupLoading ? 'Preparando backup...' : 'Backup do banco'}
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <span className="tip-spark"><Icon name="sparkles" /></span>
            <strong>Um pouco todo dia.</strong>
            <p>Pequenos passos também levam longe.</p>
          </div>
          <div className="profile">
            <div className="avatar">E</div>
            <div><strong>Meu espaço</strong><span>Plano pessoal</span></div>
            <span className="profile-menu"><Icon name="more" /></span>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">Meu espaço <span>/</span> <strong>{viewingSession ? viewingSession.topic : view}</strong></div>
          <div className="topbar-right">
            {activeTimerSession && <div className="active-session-timer" title={`Cronômetro da sessão: ${activeTimerSession.topic}`}>
              <span className="timer-live-dot" />
              <span className="active-timer-topic">{activeTimerSession.topic}</span>
              <strong>{formatElapsedTime(getElapsedSeconds(activeTimerSession, clockNow))}</strong>
            </div>}
            <span className="today-label">{new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(today)}</span>
            {plans.length > 0 && <details className="plan-filter">
              <summary><Icon name="layers" /><span className="filter-selection">{planFilterLabel}</span><Icon name="chevron" className="filter-chevron" /></summary>
              <div className="plan-filter-menu">
                <button className={`filter-all ${selectedPlanIds === null ? 'selected' : ''}`} type="button" onClick={() => setSelectedPlanIds(null)}>Todos os planos</button>
                <div className="filter-separator" />
                {plans.map((item) => (
                  <div className="plan-filter-row" key={item.id}>
                    <label className="plan-filter-option">
                      <input
                        type="checkbox"
                        checked={selectedPlanIds === null || selectedPlanIds.includes(item.id)}
                        onChange={(event) => {
                          const current = selectedPlanIds ?? plans.map((planItem) => planItem.id)
                          const updated = event.currentTarget.checked
                            ? [...current, item.id]
                            : current.filter((id) => id !== item.id)
                          setSelectedPlanIds(updated.length === plans.length ? null : updated)
                        }}
                      />
                      <span>{item.name}</span>
                    </label>
                  </div>
                ))}
              </div>
            </details>}
            <div className="avatar top-avatar">E</div>
          </div>
        </header>

        <div className="page-content">
          {viewingSession ? (
            <SessionDetailsPage key={viewingSession.id} session={viewingSession} planName={plans.find((item) => item.id === viewingSession.study_plan_id)?.name} overdue={isOverdue(viewingSession, today)} clockNow={clockNow} onClose={() => setViewingSession(null)} onSessionUpdate={updateSessionFromDetails} />
          ) : <>
          {error && <div className="alert error-alert" role="alert">{error}</div>}
          {notice && <div className="alert success-alert" role="status">{notice}</div>}
          {loading && plans.length === 0 ? (
            <div className="loading-state"><span className="spinner" /> Carregando seu espaço de estudos...</div>
          ) : plans.length === 0 && view !== 'Planos' ? (
            <section className="empty-state">
              <div className="empty-icon"><Icon name="sparkles" /></div>
              <p className="eyebrow">SEU PRÓXIMO CAPÍTULO</p>
              <h1>Vamos organizar seus estudos?</h1>
              <p>Crie seu primeiro plano e transforme seus objetivos em uma rotina possível.</p>
            </section>
          ) : selectedPlans.length === 0 && view !== 'Planos' ? (
            <section className="empty-state">
              <div className="empty-icon"><Icon name="layers" /></div>
              <p className="eyebrow">FILTRO DE PLANOS</p>
              <h1>Nenhum plano selecionado</h1>
              <p>Escolha um ou mais planos no seletor para visualizar seus dados.</p>
              <div className="welcome-actions">
                <button className="button primary" onClick={() => setSelectedPlanIds(null)}>Mostrar todos os planos</button>
              </div>
            </section>
          ) : (
            <>
              <section className="welcome-row">
                <div>
                  <p className="eyebrow">{view === 'Visão geral' ? 'SEU ESPAÇO DE ESTUDOS' : 'PLANEJADOR DE ESTUDOS'}</p>
                  <h1>{view === 'Visão geral' ? 'Olá, vamos estudar?' : view}</h1>
                  <p className="page-subtitle">{view === 'Visão geral' ? 'Seu progresso acontece um dia de cada vez.' : `Acompanhe e organize ${view.toLocaleLowerCase()} do seu plano.`}</p>
                </div>
              </section>

              {view === 'Visão geral' && (
                <>
                  <section className="plan-banner">
                    <div className="plan-badge"><Icon name="sparkles" /></div>
                    <div className="plan-info">
                      <span className="eyebrow">{selectedPlans.length === 1 ? 'PLANO SELECIONADO' : 'PLANOS SELECIONADOS'}</span>
                      <h2>{planBannerTitle}</h2>
                      <p>{planBannerPeriod}</p>
                    </div>
                    <div className="plan-hours">
                      <span>DEDICAÇÃO SEMANAL</span>
                      <strong>{stats?.weekly_hours ?? 0}<small>h / semana</small></strong>
                    </div>
                  </section>

                  <section className="stats-grid" aria-label="Resumo do progresso">
                    <article className="stat-card">
                      <div className="stat-head"><span>Sessões no plano</span><span className="stat-icon lavender"><Icon name="clock" /></span></div>
                      <strong className="stat-value">{stats?.sessions ?? 0}</strong>
                      <span className="stat-note">{stats?.pending_sessions ?? 0} sessões pendentes</span>
                    </article>
                    <article className="stat-card">
                      <div className="stat-head"><span>Concluídas</span><span className="stat-icon mint"><Icon name="check" /></span></div>
                      <strong className="stat-value">{stats?.completed_sessions ?? 0}<small> / {stats?.sessions ?? 0}</small></strong>
                      <span className="stat-note">{stats?.completed_sessions === 1 ? 'sessão finalizada' : 'sessões finalizadas'}</span>
                    </article>
                    <article className="stat-card progress-card">
                      <div className="stat-head"><span>Progresso geral</span><span className="stat-icon peach"><Icon name="trend" /></span></div>
                      <strong className="stat-value">{stats?.progress ?? 0}<small>%</small></strong>
                      <div className="progress-track"><span style={{ width: `${stats?.progress ?? 0}%` }} /></div>
                    </article>
                    <article className="stat-card">
                      <div className="stat-head"><span>Horas estudadas</span><span className="stat-icon blue"><Icon name="clock" /></span></div>
                      <strong className="stat-value">{stats?.completed_hours ?? 0}<small>h</small></strong>
                      <span className="stat-note">{stats?.remaining_hours ?? 0}h restantes no plano</span>
                    </article>
                  </section>

                  <section className="panel full-panel">
                    <div className="panel-heading calendar-week-heading">
                      <div><p className="eyebrow">ORGANIZE SEU TEMPO</p><span className="date-range">{calendarWeekRange}</span></div>
                      <div className="calendar-week-controls">
                        <button className="calendar-nav-button" aria-label="Semana anterior" title="Semana anterior" onClick={() => setCalendarWeekOffset((offset) => offset - 1)}><Icon name="arrow" className="calendar-arrow-left" /></button>
                        <button className="calendar-nav-button" aria-label="Próxima semana" title="Próxima semana" onClick={() => setCalendarWeekOffset((offset) => offset + 1)}><Icon name="arrow" /></button>
                        <button className="button secondary small-button replan-button" disabled={replanning} title="Redistribuir todas as sessões pendentes dos planos selecionados" onClick={() => void replanPendingSessions()}><Icon name="refresh" />{replanning ? 'Replanejando...' : 'Replanejar pendentes'}</button>
                      </div>
                    </div>
                    <div className="week-grid detailed-week">
                      {calendarWeekDays.map(({ label, date, key }) => (
                        <div className={`week-day ${key === dateKey(today) ? 'is-today' : ''}`} key={key}>
                          <span className="day-name">{label}</span>
                          <div className="day-card">
                            <span className="day-number">{date.getDate()}</span>
                            <div className="day-events">
                              {planSessions.filter((session) => session.scheduled_date.slice(0, 10) === key).map((session) => <SessionCard key={session.id} session={session} onOpen={setViewingSession} onEdit={openEditSession} overdue={isOverdue(session, today)} />)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="calendar-footer"><span><i className="legend-dot" /> Sessão pendente</span><span><i className="legend-dot complete-dot" /> Sessão concluída</span></div>
                  </section>

                  <section className="bottom-grid">
                    <article className="panel phases-panel">
                      <div className="panel-heading">
                        <div><p className="eyebrow">SUA JORNADA</p><h2>Fases do plano</h2></div>
                        <button className="text-button" onClick={() => setView('Fases')}>Ver todas <Icon name="arrow" /></button>
                      </div>
                      {planPhases.length ? (
                        <div className="phase-list">
                          {planPhases.slice(0, 3).map((phase, index) => {
                            const total = planSessions.filter((session) => session.study_phase_id === phase.id).length
                            const done = planSessions.filter((session) => session.study_phase_id === phase.id && session.status === 'completed').length
                            const percent = total ? Math.round(done / total * 100) : 0
                            const sourcePlan = selectedPlans.find((item) => item.id === phase.study_plan_id)
                            return (
                              <div className="phase-row" key={phase.id}>
                                <span className="phase-number" style={{ backgroundColor: `${phase.color}18`, color: phase.color }}>{String(index + 1).padStart(2, '0')}</span>
                                <div className="phase-main"><strong>{phase.name}</strong>{selectedPlans.length > 1 && <span className="phase-plan">{sourcePlan?.name}</span>}<div className="phase-progress"><span style={{ width: `${percent}%`, backgroundColor: phase.color }} /></div></div>
                                <span className="phase-percent">{percent}%</span>
                              </div>
                            )
                          })}
                        </div>
                      ) : <div className="small-empty">Adicione fases para dividir seus objetivos em etapas.</div>}
                    </article>
                  </section>
                </>
              )}

              {view === 'Planos' && (
                <section className="panel full-panel">
                  <div className="panel-heading">
                    <div><p className="eyebrow">SEUS OBJETIVOS</p><h2>Planos de estudo</h2></div>
                    <button className="button primary small-button" onClick={() => openModal('plan')}><Icon name="plus" />Novo Plano</button>
                  </div>
                  {plans.length ? <div className="plan-grid">
                    {plans.map((planItem) => {
                      const weeklyHours = Object.values(planItem.schedule ?? {}).reduce((sum, hours) => sum + Number(hours), 0)
                      const planSessionCount = sessions.filter((session) => session.study_plan_id === planItem.id).length
                      return <article className="plan-card" key={planItem.id}>
                        <div className="plan-card-heading"><span className="plan-badge"><Icon name="layers" /></span><span className="plan-card-actions"><button className="edit-session-button" type="button" aria-label={`Editar plano ${planItem.name}`} title="Editar plano" onClick={() => openEditPlan(planItem)}><Icon name="edit" /></button><button className="delete-plan-button" type="button" aria-label={`Excluir plano ${planItem.name}`} title={`Excluir plano ${planItem.name}`} disabled={deletingPlanId !== null} onClick={() => void deletePlan(planItem)}><Icon name="trash" /></button></span></div>
                        <strong>{planItem.name}</strong>
                        <p>{formatDate(planItem.period_start, { day: 'numeric', month: 'short' })} – {formatDate(planItem.period_end, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                        <div className="plan-card-stats"><span><strong>{weeklyHours}</strong> h/semana</span><span><strong>{planSessionCount}</strong> sessões</span></div>
                      </article>
                    })}
                  </div> : <div className="small-empty large-empty">Crie um plano de estudos para organizar suas sessões.</div>}
                </section>
              )}

              {view === 'Sessões' && (
                <section className="panel full-panel">
                  <div className="panel-heading"><div><p className="eyebrow">SEU PLANO</p><h2>Todas as sessões</h2></div><div className="phase-heading-actions"><button className="button secondary small-button" onClick={() => openModal('sessionImport')}><Icon name="book" />Importar do Excel</button><button className="button danger small-button" type="button" disabled={deletingSessions || planSessions.length === 0} title="Excluir sessões dos planos selecionados" onClick={() => void deleteSessions()}><Icon name="trash" />{deletingSessions ? 'Excluindo...' : 'Excluir sessões'}</button><button className="button primary small-button" onClick={() => openModal('session')}><Icon name="plus" />Nova sessão</button></div></div>
                  {planSessions.length ? <div className="session-table">
                    <div className="table-head"><span>SESSÃO</span><span>DATA</span><span>DURAÇÃO</span><span>FASE</span><span>STATUS</span><span /></div>
                    {planSessions.map((session) => <SessionRow key={session.id} session={session} planName={selectedPlans.find((item) => item.id === session.study_plan_id)?.name} onToggle={toggleSession} onEdit={openEditSession} />)}
                  </div> : <div className="small-empty large-empty">Ainda não há sessões neste plano. Crie a primeira para começar.</div>}
                </section>
              )}

              {view === 'Fases' && (
                <section className="panel full-panel">
                  <div className="panel-heading"><div><p className="eyebrow">ETAPAS DO PLANO</p><h2>Fases de estudo</h2></div><div className="phase-heading-actions"><button className="button secondary small-button" onClick={() => openModal('phaseImport')}><Icon name="book" />Importar do Excel</button><button className="button primary small-button" onClick={() => openModal('phase')}><Icon name="plus" />Nova fase</button></div></div>
                  {planPhases.length ? <div className="card-list">
                    {planPhases.map((phase, index) => {
                      const items = planSessions.filter((session) => session.study_phase_id === phase.id)
                      const completed = items.filter((session) => session.status === 'completed').length
                      const sourcePlan = selectedPlans.find((item) => item.id === phase.study_plan_id)
                      return <article className="phase-card" key={phase.id}>
                        <span className="phase-number large-number" style={{ backgroundColor: `${phase.color}18`, color: phase.color }}>{String(index + 1).padStart(2, '0')}</span>
                        <div className="phase-main"><strong>{phase.name}</strong><p>{sourcePlan?.name}{phase.description ? ` · ${phase.description}` : ''}</p><div className="phase-progress"><span style={{ width: `${items.length ? completed / items.length * 100 : 0}%`, backgroundColor: phase.color }} /></div><span className="phase-meta">{completed} de {items.length} sessões concluídas</span></div>
                        <span className="phase-percent">{items.length ? Math.round(completed / items.length * 100) : 0}%</span>
                        <div className="phase-card-actions">
                          <button className="edit-session-button" type="button" aria-label={`Editar fase ${phase.name}`} title="Editar fase" onClick={() => openEditPhase(phase)}><Icon name="edit" /></button>
                          <button className="delete-plan-button" type="button" aria-label={`Excluir fase ${phase.name}`} title="Excluir fase" disabled={deletingPhaseId !== null} onClick={() => void deletePhase(phase)}><Icon name="trash" /></button>
                        </div>
                      </article>
                    })}
                  </div> : <div className="small-empty large-empty">Divida seu plano em etapas para acompanhar a jornada.</div>}
                </section>
              )}

              {view === 'Materiais' && (
                <section className="panel full-panel">
                  <div className="panel-heading"><div><p className="eyebrow">SUA BIBLIOTECA</p><h2>Materiais e links</h2></div><div className="phase-heading-actions"><button className="button secondary small-button" onClick={() => openModal('materialImport')}><Icon name="book" />Importar do Excel</button><button className="button primary small-button" onClick={() => openModal('material')}><Icon name="plus" />Adicionar material</button></div></div>
                  {planMaterials.length ? <div className="material-grid">
                    {planMaterials.map((material) => <article className="material-card material-card-managed" key={material.id}>
                      <div className="material-card-header">
                        <span className="material-icon"><Icon name="external" /></span>
                        <div className="material-card-actions">
                          <button className="edit-session-button" type="button" aria-label={`Editar material ${material.title}`} title="Editar material" onClick={() => openEditMaterial(material)}><Icon name="edit" /></button>
                          <button className="delete-plan-button" type="button" aria-label={`Excluir material ${material.title}`} title="Excluir material" disabled={deletingMaterialId !== null} onClick={() => void deleteMaterial(material)}><Icon name="trash" /></button>
                        </div>
                      </div>
                      <a className="material-card-link" href={material.kind === 'pdf' ? `/api/materials/${material.id}/file` : material.url} target="_blank" rel="noreferrer">
                        <span className="material-kind">{material.kind === 'pdf' ? 'PDF' : material.kind}</span>
                        <strong>{material.title}</strong>
                        <span>{selectedPlans.find((item) => item.id === material.study_plan_id)?.name}{material.phase?.name ? ` · ${material.phase.name}` : ''}</span>
                        <span className="material-url">{material.kind === 'pdf' ? 'Abrir arquivo' : new URL(material.url).hostname}</span>
                      </a>
                    </article>)}
                  </div> : <div className="small-empty large-empty">Guarde aqui links, vídeos e referências importantes para seus estudos.</div>}
                </section>
              )}
            </>
          )}
          </>}
        </div>
      </main>

      {backupLoading && <div className="backup-loading-backdrop" role="status" aria-live="polite"><section className="backup-loading-card"><span className="spinner" /><strong>Gerando backup do banco...</strong><p>Aguarde. O arquivo .dump será baixado automaticamente.</p></section></div>}
      {modal && <Modal kind={modal} plans={selectedPlans} phases={phases} materials={materials} today={today} saving={saving} error={error} session={editingSession ?? undefined} plan={editingPlan ?? undefined} phase={editingPhase ?? undefined} material={editingMaterial ?? undefined} onClose={closeModal} onSubmit={submitForm} />}
    </div>
  )
}

function SessionCard({ session, onOpen, onEdit, overdue = false }: { session: Session; onOpen: (session: Session) => void; onEdit: (session: Session) => void; overdue?: boolean }) {
  return <article className={`calendar-event session-card ${session.status}${overdue ? ' overdue' : ''}`}>
    <button type="button" className="session-card-details" onClick={() => onOpen(session)} aria-label={`Ver detalhes da sessão ${session.topic}`}>
      <strong>{session.topic}</strong>
      <span>{session.duration_minutes} min · {session.phase?.name ?? session.focus ?? 'Estudo'}</span>
      <span className={`card-status ${session.status}`}>{sessionStatusLabel(session)}</span>
    </button>
    <button type="button" className="calendar-session-edit" onClick={() => onEdit(session)} aria-label={`Editar sessão ${session.topic}`} title="Editar sessão">
      <Icon name="edit" />
    </button>
  </article>
}

function SessionDetailsPage({ session, planName, overdue, clockNow, onClose, onSessionUpdate }: {
  session: Session
  planName?: string
  overdue: boolean
  clockNow: number
  onClose: () => void
  onSessionUpdate: (session: Session) => void
}) {
  const [notes, setNotes] = useState(session.notes ?? '')
  const [savingNotes, setSavingNotes] = useState(false)
  const [checklist, setChecklist] = useState(session.checklist ?? [])
  const [newChecklistItem, setNewChecklistItem] = useState('')
  const [savingChecklist, setSavingChecklist] = useState(false)
  const [progressAction, setProgressAction] = useState('')
  const [error, setError] = useState('')
  const completedChecklistItems = checklist.filter((item) => item.completed).length
  const timerRunning = Boolean(session.timer_started_at)
  const elapsedSeconds = getElapsedSeconds(session, clockNow)

  async function runProgressAction(action: 'start' | 'pause' | 'complete') {
    setProgressAction(action)
    setError('')
    try {
      const updatedSession = await request<Session>(`/api/sessions/${session.id}/progress`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      })
      onSessionUpdate(updatedSession)
    } catch (progressError) {
      setError(progressError instanceof Error ? progressError.message : 'Não foi possível atualizar o andamento.')
    } finally {
      setProgressAction('')
    }
  }

  async function saveNotes() {
    setSavingNotes(true)
    setError('')
    try {
      const updatedSession = await request<Session>(`/api/sessions/${session.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes: notes.trim() || null }),
      })
      setNotes(updatedSession.notes ?? '')
      onSessionUpdate(updatedSession)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar as anotações.')
    } finally {
      setSavingNotes(false)
    }
  }

  async function saveChecklist(nextChecklist: SessionChecklistItem[]) {
    const previousChecklist = checklist
    setChecklist(nextChecklist)
    setSavingChecklist(true)
    setError('')
    try {
      const updatedSession = await request<Session>(`/api/sessions/${session.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ checklist: nextChecklist }),
      })
      setChecklist(updatedSession.checklist ?? [])
      onSessionUpdate(updatedSession)
      return true
    } catch (saveError) {
      setChecklist(previousChecklist)
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o checklist.')
      return false
    } finally {
      setSavingChecklist(false)
    }
  }

  async function addChecklistItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = newChecklistItem.trim()
    if (!text || savingChecklist) return

    const saved = await saveChecklist([...checklist, { id: crypto.randomUUID(), text, completed: false }])
    if (saved) setNewChecklistItem('')
  }

  return <section className="session-details-page" aria-labelledby="session-details-title">
      <button className="button secondary session-back-button" type="button" onClick={onClose}><Icon name="arrow" className="calendar-arrow-left" />Voltar</button>
      <div className="session-details-heading">
        <div><p className="eyebrow">DETALHES DA SESSÃO</p><h1 id="session-details-title">{session.topic}</h1></div>
        <span className={`status-pill ${session.status}${overdue ? ' overdue-pill' : ''}`}>{overdue ? `Atrasada · ${sessionStatusLabel(session)}` : sessionStatusLabel(session)}</span>
      </div>
      <div className="session-details-content">
        <div className="session-details-meta">
          <span>{formatDate(session.scheduled_date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <span>{session.duration_minutes} minutos planejados</span>
        </div>
        <div className="session-details-overview">
          <section className="session-progress-panel" aria-label="Cronômetro e andamento">
            <div><span className="eyebrow">TEMPO ESTUDADO</span><strong className="session-timer" aria-live="off">{formatElapsedTime(elapsedSeconds)}</strong></div>
            <div className="session-progress-actions">
              {session.status !== 'completed' && <button className="button primary" type="button" disabled={progressAction !== ''} onClick={() => void runProgressAction(timerRunning ? 'pause' : 'start')}>
                <Icon name="clock" />{progressAction === (timerRunning ? 'pause' : 'start') ? 'Salvando...' : timerRunning ? 'Pausar cronômetro' : elapsedSeconds > 0 ? 'Retomar sessão' : 'Iniciar sessão'}
              </button>}
              {session.status !== 'completed' && <button className="button complete-session-button" type="button" disabled={progressAction !== ''} onClick={() => void runProgressAction('complete')}><Icon name="check" />Concluir totalmente</button>}
            </div>
          </section>
          <div className="session-details-context">
            <section className="session-detail-item"><strong>Plano</strong><p>{planName || 'Não informado'}</p></section>
            <section className="session-detail-item"><strong>Foco / matéria</strong><p>{session.focus || 'Não informado'}</p></section>
            <section className="session-detail-item"><strong>Fase</strong><p>{session.phase?.name || 'Não informada'}</p></section>
          </div>
        </div>
        {error && <div className="alert error-alert" role="alert">{error}</div>}
        <section className="session-detail-item"><strong>Meta</strong><p>{session.goal || 'Nenhuma meta informada.'}</p></section>
        <section className="session-detail-item"><strong>Atividades</strong><p>{session.activities || 'Nenhuma atividade informada.'}</p></section>
        {(() => {
          const sessionMaterials = session.materials?.length
            ? session.materials
            : session.material ? [session.material] : []
          return sessionMaterials.length
            ? <section className="session-detail-materials-section">
                <strong>Materiais relacionados</strong>
                <div className="material-grid">{sessionMaterials.map((material) => <a className="material-card" href={material.kind === 'pdf' ? `/api/materials/${material.id}/file` : material.url} target="_blank" rel="noreferrer" key={material.id}>
                  <span className="material-icon"><Icon name="external" /></span>
                  <span className="material-kind">{material.kind === 'pdf' ? 'PDF' : material.kind}</span>
                  <strong>{material.title}</strong>
                  <span>Material da sessão</span>
                  <span className="material-url">{material.kind === 'pdf' ? 'Abrir arquivo' : 'Abrir material'}</span>
                </a>)}</div>
              </section>
            : <div className="session-detail-empty">Nenhum material relacionado a esta sessão.</div>
        })()}
        <div className="session-productivity-tools">
          <section className="session-notes">
            <label htmlFor="session-notes">Anotações</label>
            <textarea id="session-notes" rows={5} placeholder="Registre observações, dúvidas ou pontos importantes..." value={notes} onChange={(event) => setNotes(event.currentTarget.value)} />
            <button className="button secondary" type="button" disabled={savingNotes || notes === (session.notes ?? '')} onClick={() => void saveNotes()}>{savingNotes ? 'Salvando...' : 'Salvar anotações'}</button>
          </section>
          <section className="session-checklist" aria-labelledby="session-checklist-title">
            <div className="session-checklist-heading">
              <strong id="session-checklist-title">Checklist da sessão</strong>
              <span>{checklist.length ? `${completedChecklistItems} de ${checklist.length} concluídos` : 'Nenhum item'}</span>
            </div>
            <form className="session-checklist-form" onSubmit={(event) => void addChecklistItem(event)}>
              <input aria-label="Novo item do checklist" maxLength={255} placeholder="Adicionar uma tarefa..." value={newChecklistItem} disabled={savingChecklist} onChange={(event) => setNewChecklistItem(event.currentTarget.value)} />
              <button className="button secondary" type="submit" disabled={savingChecklist || !newChecklistItem.trim()}><Icon name="plus" />Adicionar</button>
            </form>
            <div className="session-checklist-list">
              {checklist.map((item) => (
                <div className={`session-checklist-item${item.completed ? ' completed' : ''}`} key={item.id}>
                  <label>
                    <input type="checkbox" checked={item.completed} disabled={savingChecklist} onChange={(event) => void saveChecklist(checklist.map((checklistItem) => checklistItem.id === item.id ? { ...checklistItem, completed: event.currentTarget.checked } : checklistItem))} />
                    <span>{item.text}</span>
                  </label>
                  <button className="session-checklist-remove" type="button" aria-label={`Remover ${item.text}`} title="Remover item" disabled={savingChecklist} onClick={() => void saveChecklist(checklist.filter((checklistItem) => checklistItem.id !== item.id))}><Icon name="trash" /></button>
                </div>
              ))}
              {checklist.length === 0 && <p className="session-checklist-empty">Adicione tarefas para acompanhar esta sessão.</p>}
            </div>
          </section>
        </div>
      </div>
      <div className="session-details-footer"><span>Tempo total registrado: {formatElapsedTime(elapsedSeconds)}</span></div>
    </section>
}

function SessionRow({ session, planName, onToggle, onEdit }: { session: Session; planName?: string; onToggle: (session: Session) => void; onEdit: (session: Session) => void }) {
  return <div className="table-row">
    <div className="session-title"><span className="session-mark" /><div><strong>{session.topic}</strong><span>{[session.focus || session.goal || 'Sessão de estudo', planName].filter(Boolean).join(' · ')}</span></div></div>
    <span>{formatDate(session.scheduled_date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
    <span>{Math.floor(session.duration_minutes / 60) > 0 ? `${Math.floor(session.duration_minutes / 60)}h ${session.duration_minutes % 60 ? `${session.duration_minutes % 60}min` : ''}` : `${session.duration_minutes} min`}</span>
    <span>{session.phase?.name ?? '—'}</span>
    <span className={`status-pill ${session.status}`}>{sessionStatusLabel(session)}</span>
    <div className="session-row-actions">
      <button className="edit-session-button" onClick={() => onEdit(session)} aria-label={`Editar sessão ${session.topic}`} title="Editar sessão"><Icon name="edit" /></button>
      <button className={`check-button ${session.status === 'completed' ? 'checked' : ''}`} onClick={() => onToggle(session)} aria-label={session.status === 'completed' ? 'Marcar como pendente' : 'Concluir sessão'}>{session.status === 'completed' && <Icon name="check" />}</button>
    </div>
  </div>
}

function Modal({ kind, plans, phases, materials, today, saving, error, session, plan, phase, material, onClose, onSubmit }: {
  kind: ModalKind
  plans: Plan[]
  phases: Phase[]
  materials: Material[]
  today: Date
  saving: boolean
  error: string
  session?: Session
  plan?: Plan
  phase?: Phase
  material?: Material
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const titles: Record<ModalKind, string> = { plan: plan ? 'Editar plano de estudos' : 'Novo plano de estudos', session: session ? 'Editar sessão' : 'Planejar sessão', sessionImport: 'Importar sessões do Excel', phase: phase ? 'Editar fase' : 'Nova fase', phaseImport: 'Importar fases do Excel', material: material ? 'Editar material' : 'Adicionar material', materialImport: 'Importar materiais do Excel' }
  const date = dateKey(today)
  const [planId, setPlanId] = useState(String(session?.study_plan_id ?? phase?.study_plan_id ?? material?.study_plan_id ?? plans[0]?.id ?? ''))
  const initialMaterialKind = material?.kind === 'pdf' ? 'pdf' : 'link'
  const [materialKind, setMaterialKind] = useState<'link' | 'pdf'>(initialMaterialKind)
  const planPhases = phases.filter((phase) => phase.study_plan_id === Number(planId))
  const planMaterials = materials.filter((material) => material.study_plan_id === Number(planId))
  const planField = kind === 'plan' ? null : session
    ? <input type="hidden" name="study_plan_id" value={planId} />
    : phase || material
      ? <input type="hidden" name="study_plan_id" value={planId} />
      : plans.length > 1
        ? <label>Plano de estudos<select name="study_plan_id" value={planId} onChange={(event) => setPlanId(event.currentTarget.value)} required>{plans.map((plan) => <option value={plan.id} key={plan.id}>{plan.name}</option>)}</select></label>
        : <input type="hidden" name="study_plan_id" value={planId} />
  const phaseSelect = <label>Fase relacionada <select name="study_phase_id" defaultValue={session?.study_phase_id ? String(session.study_phase_id) : ''}><option value="">Sem fase específica</option>{planPhases.map((phase) => <option value={phase.id} key={phase.id}>{phase.name}</option>)}</select></label>

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="modal-heading"><div><p className="eyebrow">ESTUDIOSO</p><h2 id="modal-title">{titles[kind]}</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar"><Icon name="close" /></button></div>
      <form className="modal-form" onSubmit={onSubmit}>
        {error && <div className="alert error-alert" role="alert">{error}</div>}
        {planField}
        {kind === 'plan' && <>
          <label>Nome do plano<input name="name" placeholder="Ex.: Preparação para o vestibular" required defaultValue={plan?.name ?? ''} /></label>
          <div className="form-row"><label>Início<input name="period_start" type="date" required defaultValue={plan?.period_start ?? date} /></label><label>Fim<input name="period_end" type="date" required defaultValue={plan?.period_end ?? ''} /></label></div>
          <fieldset className="schedule-fields"><legend>Horas de estudo por dia</legend><div>{weekdays.map((day) => <label key={day}>{day}<input name={`schedule_${day}`} type="number" min="0" max="24" step="0.5" defaultValue={plan?.schedule?.[day] ?? 0} /></label>)}</div></fieldset>
        </>}
        {kind === 'session' && <>
          <label>Tema da sessão<input name="topic" placeholder="Ex.: Funções e gráficos" required defaultValue={session?.topic ?? ''} /></label>
          <div className="form-row"><label>Data<input name="scheduled_date" type="date" required defaultValue={session?.scheduled_date.slice(0, 10) ?? date} /></label><label>Duração (minutos)<input name="duration_minutes" type="number" min="1" required defaultValue={session?.duration_minutes ?? 60} /></label></div>
          <div className="form-row"><label>Foco / matéria<input name="focus" placeholder="Ex.: Matemática" defaultValue={session?.focus ?? ''} /></label>{phaseSelect}</div>
          <label>Meta<input name="goal" placeholder="O que você quer alcançar?" defaultValue={session?.goal ?? ''} /></label>
          <label>Atividades<textarea name="activities" rows={2} placeholder="Leitura, revisão, anotações..." defaultValue={session?.activities ?? ''} /></label>
          <fieldset className="session-materials-field"><legend>Materiais relacionados</legend>
            {planMaterials.length
              ? <div className="session-material-options">{planMaterials.map((material) => {
                  const selectedIds = session?.materials?.map((item) => item.id)
                    ?? (session?.study_material_id ? [session.study_material_id] : [])
                  return <label key={material.id}><input type="checkbox" name="material_ids" value={material.id} defaultChecked={selectedIds.includes(material.id)} /><span>{material.title}</span></label>
                })}</div>
              : <p>Nenhum material cadastrado neste plano.</p>}
          </fieldset>
        </>}
        {kind === 'phase' && <>
          <label>Nome da fase<input name="name" placeholder="Ex.: Fundamentos" required defaultValue={phase?.name ?? ''} /></label>
          <label>Descrição<textarea name="description" rows={3} placeholder="O que será estudado nesta etapa?" defaultValue={phase?.description ?? ''} /></label>
          <label>Cor da fase<input className="color-input" name="color" type="color" defaultValue={phase?.color ?? '#7667e8'} /></label>
        </>}
        {kind === 'phaseImport' && <>
          <div className="phase-import-info"><p>Baixe o modelo, preencha a coluna <strong>Nome da fase</strong> (obrigatória) e, se quiser, a coluna <strong>Descrição</strong>.</p><p>As cores serão escolhidas aleatoriamente para cada fase importada.</p></div>
          <button className="button secondary phase-template-button" type="button" onClick={downloadPhaseTemplate}>Baixar modelo Excel (.xlsx)</button>
          <label>Planilha Excel<input name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required /></label>
        </>}
        {kind === 'sessionImport' && <>
          <div className="phase-import-info"><p>Baixe o modelo. <strong>Tema da sessão, Data e Duração (minutos)</strong> são obrigatórios.</p><p>Foco, Fase, Meta, Atividades e Material são opcionais. Se o material não estiver cadastrado no plano escolhido, o texto da coluna Material será salvo nas anotações da sessão.</p></div>
          <button className="button secondary phase-template-button" type="button" onClick={downloadSessionTemplate}>Baixar modelo Excel (.xlsx)</button>
          <label>Planilha Excel<input name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required /></label>
        </>}
        {kind === 'materialImport' && <>
          <div className="phase-import-info"><p>Baixe o modelo e preencha as colunas <strong>Nome do material</strong> e <strong>Link</strong>. Todos os itens serão cadastrados como links; para PDFs, use o cadastro individual e envie o arquivo.</p></div>
          <button className="button secondary phase-template-button" type="button" onClick={downloadMaterialTemplate}>Baixar modelo Excel (.xlsx)</button>
          <label>Planilha Excel<input name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required /></label>
        </>}
        {kind === 'material' && <>
          <label>Nome do material<input name="title" placeholder="Ex.: Guia de funções" required defaultValue={material?.title ?? ''} /></label>
          <label>Tipo<select name="kind" value={materialKind} onChange={(event) => {
            const value = event.currentTarget.value
            if (value === 'link' || value === 'pdf') setMaterialKind(value)
          }}><option value="link">Link</option><option value="pdf">PDF</option></select></label>
          {materialKind === 'pdf'
            ? <label>Arquivo PDF (máx. 30 MB){material?.kind === 'pdf' && <span>Envie um novo arquivo apenas para substituí-lo.</span>}<input name="file" type="file" accept="application/pdf,.pdf" required={!material || material.kind !== 'pdf'} /></label>
            : <label>Link<input name="url" type="url" placeholder="https://" required defaultValue={material?.kind === 'pdf' ? '' : material?.url ?? ''} /></label>}
        </>}
        <div className="modal-actions"><button className="button secondary" type="button" onClick={onClose}>Cancelar</button><button className="button primary" type="submit" disabled={saving}>{saving ? 'Salvando...' : session || plan || phase || material ? 'Salvar alterações' : 'Salvar'}</button></div>
      </form>
    </section>
  </div>
}

export default App
