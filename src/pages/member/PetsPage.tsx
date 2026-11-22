import { type FormEvent, useEffect, useState } from 'react'
import styled from 'styled-components'

import { Card, Skeleton } from '../../components/Dashboard'
import PageLayout from '../../components/PageLayout'
import { ApiError } from '../../utils/api'
import { PET_SPECIES_GROUPS } from '../../utils/petSpecies'
import {
  addPetApi,
  deletePetApi,
  getPetsApi,
  updatePetApi,
  type Pet,
} from '../../utils/user'

const PHOTO_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'])
const PHOTO_LIMIT = 5 * 1024 * 1024

type Draft = {
  id: string | null
  name: string
  species: string
  birthday: string
  photo: File | null
  photoUrl: string
  isPublic: boolean
}

const emptyDraft = (): Draft => ({
  id: null,
  name: '',
  species: '',
  birthday: '',
  photo: null,
  photoUrl: '',
  isPublic: false,
})

function todayIso() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function validate(draft: Draft) {
  if (!draft.name.trim()) return '請填名字'
  if (draft.name.trim().length > 40) return '名字最多 40 個字'
  if (!draft.species) return '請選擇物種'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.birthday)) return '請選擇生日'
  if (draft.birthday > todayIso()) return '生日不能是未來日期'
  if (!draft.id && !draft.photo) return '請上傳照片'
  if (draft.photo && !PHOTO_TYPES.has(draft.photo.type)) return '只支援 jpg、png、webp、gif'
  if (draft.photo && draft.photo.size > PHOTO_LIMIT) return '照片不能超過 5MB'
  return null
}

export default function PetsPage() {
  const [pets, setPets] = useState<Pet[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [preview, setPreview] = useState('')
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    getPetsApi()
      .then((data) => {
        if (!active) return
        setPets(data?.pets ?? [])
        setError(null)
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
    }
  }, [])

  useEffect(() => {
    if (!draft.photo) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(draft.photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [draft.photo])

  function openCreate() {
    setDraft(emptyDraft())
    setFormOpen(true)
    setError(null)
    setPendingDeleteId(null)
  }

  function openEdit(pet: Pet) {
    setDraft({
      id: pet.id,
      name: pet.name,
      species: pet.species,
      birthday: pet.birthday,
      photo: null,
      photoUrl: pet.photoUrl,
      isPublic: Boolean(pet.isPublic),
    })
    setFormOpen(true)
    setError(null)
    setPendingDeleteId(null)
  }

  function closeForm() {
    setFormOpen(false)
    setDraft(emptyDraft())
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
      birthday: draft.birthday,
      isPublic: draft.isPublic,
      photo: draft.photo,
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

  const photoSrc = preview || draft.photoUrl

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
              <PhotoField>
                {photoSrc ? <PhotoPreview src={photoSrc} alt="" /> : <PhotoEmpty>照片</PhotoEmpty>}
                <PhotoInput
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null
                    setDraft((current) => ({ ...current, photo: file }))
                  }}
                />
              </PhotoField>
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
                    setDraft((current) => ({ ...current, species: event.target.value }))
                  }
                  required
                >
                  <option value="">請選擇</option>
                  {PET_SPECIES_GROUPS.map((group) => (
                    <optgroup key={group.animal} label={group.animal}>
                      {group.species.map((species) => (
                        <option key={species} value={species}>
                          {species}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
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
                />
              </Field>
              <PublicRow>
                <input
                  type="checkbox"
                  checked={draft.isPublic}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, isPublic: event.target.checked }))
                  }
                />
                <span>
                  公開
                  <small>其他人可以看到這隻寵物</small>
                </span>
              </PublicRow>
              <Actions>
                <Ghost type="button" onClick={closeForm} disabled={saving}>
                  取消
                </Ghost>
                <Primary type="submit" disabled={saving}>
                  {saving ? '儲存中…' : draft.id ? '儲存' : '新增'}
                </Primary>
              </Actions>
            </FormCard>
          ) : null}

          {error ? <ErrorText>{error}</ErrorText> : null}

          {pets.length ? (
            <List>
              {pets.map((pet) => (
                <PetCard key={pet.id}>
                  <PetPhoto src={pet.photoUrl} alt="" />
                  <PetBody>
                    <PetName>{pet.name}</PetName>
                    <PetMeta>{pet.species}</PetMeta>
                    <PetMeta>{pet.birthday}</PetMeta>
                    <PetMeta>{pet.isPublic ? '公開' : '不公開'}</PetMeta>
                    <PetActions>
                      <TextButton type="button" onClick={() => openEdit(pet)} disabled={saving}>
                        編輯
                      </TextButton>
                      {pendingDeleteId === pet.id ? (
                        <>
                          <TextButton type="button" onClick={() => void onDelete(pet.id)} disabled={saving}>
                            確定刪除
                          </TextButton>
                          <TextButton type="button" onClick={() => setPendingDeleteId(null)} disabled={saving}>
                            取消
                          </TextButton>
                        </>
                      ) : (
                        <TextButton type="button" onClick={() => setPendingDeleteId(pet.id)} disabled={saving}>
                          刪除
                        </TextButton>
                      )}
                    </PetActions>
                  </PetBody>
                </PetCard>
              ))}
            </List>
          ) : null}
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

const PublicRow = styled.label`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: #ffffff;
  font-size: 0.95rem;
  font-weight: 700;

  input {
    width: 1.15rem;
    height: 1.15rem;
    accent-color: #6cc762;
  }

  small {
    display: block;
    margin-top: 0.15rem;
    color: var(--dash-muted);
    font-size: 0.78rem;
    font-weight: 500;
  }
`

const FormCard = styled(Card)`
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 1rem;
`

const PhotoField = styled.label`
  display: grid;
  place-items: center;
  cursor: pointer;
`

const PhotoPreview = styled.img`
  width: 7rem;
  height: 7rem;
  object-fit: cover;
  border-radius: 1.25rem;
  background: #1c1c1e;
`

const PhotoEmpty = styled.span`
  display: grid;
  place-items: center;
  width: 7rem;
  height: 7rem;
  border: 1px dashed rgba(255, 255, 255, 0.28);
  border-radius: 1.25rem;
  color: var(--dash-muted);
  font-size: 0.9rem;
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
  color: #ffffff;
  font-size: 0.9rem;
  font-weight: 600;

  input,
  select {
    width: 100%;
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

  select {
    appearance: none;
  }

  input:focus,
  select:focus {
    outline: 2px solid #6cc762;
    outline-offset: 1px;
  }
`

const Actions = styled.div`
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 0.6rem;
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

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  margin-top: 0.9rem;
`

const PetCard = styled(Card)`
  display: flex;
  gap: 0.85rem;
  align-items: center;
  padding: 0.85rem;
`

const PetPhoto = styled.img`
  width: 4.5rem;
  height: 4.5rem;
  object-fit: cover;
  border-radius: 1rem;
  background: #1c1c1e;
  flex: none;
`

const PetBody = styled.div`
  min-width: 0;
`

const PetName = styled.p`
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
`

const PetMeta = styled.p`
  margin: 0.15rem 0 0;
  color: var(--dash-muted);
  font-size: 0.82rem;
`

const PetActions = styled.div`
  display: flex;
  gap: 0.85rem;
  margin-top: 0.35rem;
`

const TextButton = styled.button`
  padding: 0;
  border: 0;
  background: transparent;
  color: #ffffff;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    cursor: wait;
    opacity: 0.6;
  }
`
