import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import styled from 'styled-components'

import { Card, Skeleton } from '../../components/Dashboard'
import PageLayout from '../../components/PageLayout'
import { ApiError } from '../../utils/api'
import { PET_SPECIES } from '../../utils/petSpecies'
import {
  addPetApi,
  deletePetApi,
  getPetsApi,
  petCoverUrl,
  petPhotoList,
  petSpeciesLabel,
  updatePetApi,
  type Pet,
} from '../../utils/user'

const PHOTO_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'])
const PHOTO_LIMIT = 5 * 1024 * 1024
const PHOTO_MAX = 9

type DraftPhoto = {
  key: string
  kind: 'existing' | 'new'
  src: string
  remoteUrl?: string
  file?: File
}

type Draft = {
  id: string | null
  name: string
  species: string
  speciesNote: string
  birthday: string
  photos: DraftPhoto[]
}

const emptyDraft = (): Draft => ({
  id: null,
  name: '',
  species: '',
  speciesNote: '',
  birthday: '',
  photos: [],
})

function todayIso() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function nextPhotoKey() {
  return `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function validate(draft: Draft) {
  if (!draft.name.trim()) return '請填名字'
  if (draft.name.trim().length > 40) return '名字最多 40 個字'
  if (!draft.species) return '請選擇物種'
  if (draft.species === '其他') {
    if (!draft.speciesNote.trim()) return '請填寫其他物種'
    if (draft.speciesNote.trim().length > 40) return '其他物種最多 40 個字'
  }
  if (!draft.id) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.birthday)) return '請選擇生日'
    if (draft.birthday > todayIso()) return '生日不能是未來日期'
  } else if (!draft.birthday) {
    return '請選擇生日'
  }
  if (!draft.photos.length) return '請上傳照片'
  if (draft.photos.length > PHOTO_MAX) return `照片最多 ${PHOTO_MAX} 張`
  for (const photo of draft.photos) {
    if (photo.kind !== 'new' || !photo.file) continue
    if (!PHOTO_TYPES.has(photo.file.type)) return '只支援 jpg、png、webp、gif'
    if (photo.file.size > PHOTO_LIMIT) return '照片不能超過 5MB'
  }
  return null
}

function revokeNewPhotos(photos: DraftPhoto[]) {
  for (const photo of photos) {
    if (photo.kind === 'new' && photo.src.startsWith('blob:')) {
      URL.revokeObjectURL(photo.src)
    }
  }
}

export default function PetsPage() {
  const photoInputId = useId()
  const [pets, setPets] = useState<Pet[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const photosRef = useRef(draft.photos)
  photosRef.current = draft.photos

  useEffect(() => {
    let active = true
    setLoading(true)
    getPetsApi()
      .then((data) => {
        if (!active) return
        const list = data?.pets ?? []
        setPets(list)
        setError(null)
        if (!list.length) {
          setDraft(emptyDraft())
          setFormOpen(true)
        }
      })
      .catch((caught) => {
        if (!active) return
        setError(caught instanceof ApiError ? caught.message : '取得寵物失敗')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      revokeNewPhotos(photosRef.current)
    }
  }, [])

  function openCreate() {
    revokeNewPhotos(draft.photos)
    setDraft(emptyDraft())
    setFormOpen(true)
    setError(null)
    setPendingDeleteId(null)
  }

  function openEdit(pet: Pet) {
    revokeNewPhotos(draft.photos)
    setDraft({
      id: pet.id,
      name: pet.name,
      species: pet.species,
      speciesNote: pet.speciesNote || '',
      birthday: pet.birthday,
      photos: petPhotoList(pet).map((url) => ({
        key: nextPhotoKey(),
        kind: 'existing' as const,
        src: url,
        remoteUrl: url,
      })),
    })
    setFormOpen(true)
    setError(null)
    setPendingDeleteId(null)
  }

  function closeForm() {
    revokeNewPhotos(draft.photos)
    setFormOpen(false)
    setDraft(emptyDraft())
  }

  function removePhoto(key: string) {
    setDraft((current) => {
      const target = current.photos.find((photo) => photo.key === key)
      if (target?.kind === 'new' && target.src.startsWith('blob:')) {
        URL.revokeObjectURL(target.src)
      }
      return {
        ...current,
        photos: current.photos.filter((photo) => photo.key !== key),
      }
    })
  }

  function addPhotos(fileList: FileList | null) {
    const files = Array.from(fileList ?? [])
    if (!files.length) return

    setDraft((current) => {
      const room = PHOTO_MAX - current.photos.length
      if (room <= 0) {
        setError(`照片最多 ${PHOTO_MAX} 張`)
        return current
      }

      const next: DraftPhoto[] = []
      for (const file of files.slice(0, room)) {
        if (!PHOTO_TYPES.has(file.type)) {
          setError('只支援 jpg、png、webp、gif')
          continue
        }
        if (file.size > PHOTO_LIMIT) {
          setError('照片不能超過 5MB')
          continue
        }
        next.push({
          key: nextPhotoKey(),
          kind: 'new',
          src: URL.createObjectURL(file),
          file,
        })
      }
      if (!next.length) return current
      setError(null)
      return { ...current, photos: [...current.photos, ...next] }
    })
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validate(draft)
    if (message) {
      setError(message)
      return
    }

    const payload = {
      name: draft.name.trim(),
      species: draft.species,
      speciesNote: draft.species === '其他' ? draft.speciesNote.trim() : '',
      birthday: draft.birthday,
      photoUrls: draft.photos
        .filter((photo) => photo.kind === 'existing' && photo.remoteUrl)
        .map((photo) => photo.remoteUrl as string),
      photos: draft.photos
        .filter((photo) => photo.kind === 'new' && photo.file)
        .map((photo) => photo.file as File),
    }

    setSaving(true)
    setError(null)
    try {
      const data = draft.id
        ? await updatePetApi(draft.id, payload)
        : await addPetApi(payload)
      const pet = data?.pet
      if (!pet) throw new ApiError(draft.id ? '更新寵物失敗' : '新增寵物失敗')
      setPets((current) =>
        draft.id ? current.map((item) => (item.id === pet.id ? pet : item)) : [...current, pet],
      )
      closeForm()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : '儲存寵物失敗')
    } finally {
      setSaving(false)
    }
  }

  async function onDelete(id: string) {
    setSaving(true)
    setError(null)
    try {
      await deletePetApi(id)
      setPets((current) => current.filter((pet) => pet.id !== id))
      setPendingDeleteId(null)
      if (draft.id === id) closeForm()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : '刪除寵物失敗')
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageLayout
      title="我的寵物"
      nav
      busy={loading}
      action={
        !loading && !formOpen ? (
          <AddButton type="button" onClick={openCreate}>
            新增寵物
          </AddButton>
        ) : null
      }
    >
      {loading ? (
        <Skeleton $variant="wide" />
      ) : (
        <>
          {formOpen ? (
            <FormCard as="form" onSubmit={(event) => void onSubmit(event)}>
              <PhotoSection>
                <PhotoGrid>
                  {draft.photos.map((photo) => (
                    <PhotoItem key={photo.key}>
                      <PhotoPreview src={photo.src} alt="" />
                      <RemovePhoto
                        type="button"
                        aria-label="移除照片"
                        onClick={() => removePhoto(photo.key)}
                        disabled={saving}
                      >
                        ×
                      </RemovePhoto>
                    </PhotoItem>
                  ))}
                  {draft.photos.length < PHOTO_MAX ? (
                    <AddPhoto htmlFor={photoInputId}>
                      <span>+</span>
                      <small>新增照片</small>
                    </AddPhoto>
                  ) : null}
                </PhotoGrid>
                <PhotoInput
                  id={photoInputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  onChange={(event) => {
                    addPhotos(event.target.files)
                    event.target.value = ''
                  }}
                />
              </PhotoSection>
              <Field>
                名字
                <input
                  value={draft.name}
                  maxLength={40}
                  onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                  required
                />
              </Field>
              <Field>
                物種
                <select
                  value={draft.species}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      species: event.target.value,
                      speciesNote: event.target.value === '其他' ? current.speciesNote : '',
                    }))
                  }
                  required
                >
                  <option value="">請選擇</option>
                  {PET_SPECIES.map((species) => (
                    <option key={species} value={species}>
                      {species}
                    </option>
                  ))}
                </select>
              </Field>
              {draft.species === '其他' ? (
                <Field>
                  其他物種
                  <input
                    value={draft.speciesNote}
                    maxLength={40}
                    placeholder="請填寫物種名稱"
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, speciesNote: event.target.value }))
                    }
                    required
                  />
                </Field>
              ) : null}
              <Field>
                生日
                <input
                  type="date"
                  value={draft.birthday}
                  max={todayIso()}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, birthday: event.target.value }))
                  }
                  required
                  disabled={Boolean(draft.id)}
                  readOnly={Boolean(draft.id)}
                />
                <FieldHint>生日填寫後無法更改</FieldHint>
              </Field>
              <Actions $split={Boolean(draft.id)}>
                {draft.id ? (
                  pendingDeleteId === draft.id ? (
                    <DangerButton
                      type="button"
                      onClick={() => void onDelete(draft.id!)}
                      disabled={saving}
                    >
                      確定刪除
                    </DangerButton>
                  ) : (
                    <DangerButton
                      type="button"
                      onClick={() => setPendingDeleteId(draft.id)}
                      disabled={saving}
                    >
                      刪除
                    </DangerButton>
                  )
                ) : null}
                {draft.id && pendingDeleteId === draft.id ? (
                  <Ghost type="button" onClick={() => setPendingDeleteId(null)} disabled={saving}>
                    先不要
                  </Ghost>
                ) : (
                  <Primary type="submit" disabled={saving}>
                    {saving ? '儲存中…' : draft.id ? '儲存' : '新增'}
                  </Primary>
                )}
              </Actions>
            </FormCard>
          ) : null}

          {error ? <ErrorText>{error}</ErrorText> : null}

          {!formOpen && pets.length ? (
            <List>
              {pets.map((pet) => (
                <PetCard
                  key={pet.id}
                  type="button"
                  onClick={() => openEdit(pet)}
                  disabled={saving}
                >
                  <PetPhoto src={petCoverUrl(pet)} alt="" />
                  <PetBody>
                    <PetName>{pet.name}</PetName>
                    <PetMeta>{petSpeciesLabel(pet)}</PetMeta>
                    <PetMeta>{pet.birthday}</PetMeta>
                  </PetBody>
                </PetCard>
              ))}
            </List>
          ) : formOpen || error || pets.length ? null : (
            <EmptyState>
              <EmptyImage src="/pets/empty.svg" alt="" />
              <EmptyCaption>還沒有寵物</EmptyCaption>
            </EmptyState>
          )}
        </>
      )}
    </PageLayout>
  )
}

const AddButton = styled.button`
  min-height: 1.85rem;
  padding: 0 0.7rem;
  border: 0;
  border-radius: 999px;
  background: var(--color-primary);
  color: #ffffff;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
`

const FormCard = styled(Card)`
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: 1rem;
  overflow: hidden;
`

const PhotoSection = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  min-width: 0;
  max-width: 100%;
`

const PhotoGrid = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  min-width: 0;
  max-width: 100%;
`

const PhotoItem = styled.div`
  position: relative;
  width: 7rem;
  height: 7rem;
  flex: none;
`

const PhotoPreview = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 1.25rem;
  background: #1c1c1e;
  display: block;
`

const RemovePhoto = styled.button`
  position: absolute;
  top: 0.35rem;
  right: 0.35rem;
  width: 1.55rem;
  height: 1.55rem;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.72);
  color: #ffffff;
  font-size: 1.05rem;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;

  &:disabled {
    cursor: wait;
    opacity: 0.6;
  }
`

const AddPhoto = styled.label`
  display: grid;
  place-items: center;
  align-content: center;
  gap: 0.2rem;
  width: 7rem;
  height: 7rem;
  border: 1px dashed rgba(255, 255, 255, 0.28);
  border-radius: 1.25rem;
  color: var(--dash-muted);
  cursor: pointer;

  span {
    font-size: 1.6rem;
    line-height: 1;
    color: #ffffff;
  }

  small {
    font-size: 0.75rem;
  }
`

const PhotoInput = styled.input`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
`

const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  color: #ffffff;
  font-size: 0.9rem;
  font-weight: 600;

  input,
  select {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    min-height: 3rem;
    padding: 0 1rem;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 1rem;
    background: #1c1c1e;
    color: #ffffff;
    color-scheme: dark;
    font-size: 1rem;
    font-weight: 500;
  }

  /* iOS date control has a large intrinsic width and can blow out the card. */
  input[type='date'] {
    display: block;
    appearance: none;
    -webkit-appearance: none;
  }

  select {
    appearance: none;
  }

  input:disabled,
  input:read-only {
    opacity: 0.72;
    cursor: not-allowed;
  }

  input:focus,
  select:focus {
    outline: 2px solid #6cc762;
    outline-offset: 1px;
  }
`

const FieldHint = styled.small`
  color: var(--dash-muted);
  font-size: 0.78rem;
  font-weight: 500;
`

const Actions = styled.div<{ $split?: boolean }>`
  display: grid;
  grid-template-columns: ${({ $split }) => ($split ? '1fr 1fr' : '1fr')};
  gap: 0.6rem;
  width: 100%;
  min-width: 0;
  max-width: 100%;
`

const Primary = styled.button`
  width: 100%;
  min-height: 2.9rem;
  border: 0;
  border-radius: 999px;
  background: var(--color-primary);
  color: #ffffff;
  font-size: 0.95rem;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    cursor: wait;
    opacity: 0.7;
  }
`

const Ghost = styled.button`
  min-height: 2.9rem;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  background: transparent;
  color: #ffffff;
  font-size: 0.95rem;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    cursor: wait;
    opacity: 0.7;
  }
`

const ErrorText = styled.p`
  margin: 0.75rem 0 0;
  color: #ff453a;
  font-size: 0.9rem;
`

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.15rem;
  min-height: calc(100svh - 11.5rem);
  text-align: center;
`

const EmptyImage = styled.img`
  width: min(16rem, 72vw);
  height: auto;
  user-select: none;
`

const EmptyCaption = styled.p`
  margin: 0;
  color: var(--dash-muted);
  font-size: 0.95rem;
`

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 0.9rem;
`

const PetCard = styled.button`
  display: flex;
  flex-direction: column;
  width: 100%;
  gap: 0.75rem;
  padding: 0.85rem;
  border: 1px solid var(--dash-card-border);
  border-radius: 1.5rem;
  background: var(--dash-card);
  backdrop-filter: var(--dash-blur);
  -webkit-backdrop-filter: var(--dash-blur);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.28);
  color: inherit;
  text-align: left;
  cursor: pointer;

  &:disabled {
    cursor: wait;
    opacity: 0.7;
  }
`

const PetPhoto = styled.img`
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  border-radius: 1.1rem;
  background: #1c1c1e;
  display: block;
`

const PetBody = styled.div`
  min-width: 0;
  padding: 0 0.15rem 0.2rem;
`

const PetName = styled.p`
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.98rem;
  font-weight: 700;
`

const PetMeta = styled.p`
  margin: 0.15rem 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dash-muted);
  font-size: 0.78rem;
`

const DangerButton = styled.button`
  width: 100%;
  min-height: 2.9rem;
  border: 1px solid rgba(255, 69, 58, 0.45);
  border-radius: 999px;
  background: transparent;
  color: #ff453a;
  font-size: 0.95rem;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    cursor: wait;
    opacity: 0.7;
  }
`
