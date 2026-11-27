"use client"

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, Copy, KeyRound, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger
} from '@/components/ui/dialog'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { CreateShortcutToken } from '@/app/(dashboard)/shortcut/_actions/shortcutTokens'
import { CreateShortcutTokenSchema, CreateShortcutTokenSchemaType } from '@/schema/shortcutToken'

function CreateShortcutTokenDialog() {
    const [open, setOpen] = useState(false)
    const [createdToken, setCreatedToken] = useState<string | null>(null)
    const [copied, setCopied] = useState(false)
    const queryClient = useQueryClient()

    const form = useForm<CreateShortcutTokenSchemaType>({
        resolver: zodResolver(CreateShortcutTokenSchema),
        defaultValues: { name: 'iPhone' },
    })

    const { mutate, isPending } = useMutation({
        mutationFn: CreateShortcutToken,
        onSuccess: async ({ token }) => {
            setCreatedToken(token)
            await queryClient.invalidateQueries({ queryKey: ['shortcut-tokens'] })
        },
        onError: (e) => toast.error(e.message, { id: 'create-shortcut-token' }),
    })

    const handleOpenChange = (next: boolean) => {
        setOpen(next)
        if (!next) {
            // Chiuso il dialog il token in chiaro non deve restare in memoria.
            setCreatedToken(null)
            setCopied(false)
            form.reset()
        }
    }

    const copyToken = async () => {
        if (!createdToken) return
        try {
            await navigator.clipboard.writeText(createdToken)
            setCopied(true)
            toast.success('Token copiato', { id: 'copy-shortcut-token' })
        } catch {
            toast.error('Copia non riuscita: selezionalo e copialo a mano', { id: 'copy-shortcut-token' })
        }
    }

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button>
                    <KeyRound className="mr-2 h-4 w-4"/>
                    Genera token
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[520px]">
                {createdToken ? (
                    <>
                        <DialogHeader>
                            <DialogTitle>Ecco il tuo token</DialogTitle>
                            <DialogDescription>
                                Copialo ora e incollalo nella Shortcut quando te lo chiede:
                                per sicurezza non potrai più rivederlo.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="flex gap-2">
                            <Input readOnly value={createdToken} className="font-mono text-xs"
                                   onFocus={(e) => e.currentTarget.select()}/>
                            <Button type="button" variant="outline" size="icon" onClick={copyToken}>
                                {copied ? <Check className="h-4 w-4"/> : <Copy className="h-4 w-4"/>}
                            </Button>
                        </div>
                        <DialogFooter>
                            <Button onClick={() => handleOpenChange(false)}>Fatto</Button>
                        </DialogFooter>
                    </>
                ) : (
                    <>
                        <DialogHeader>
                            <DialogTitle>Nuovo token Shortcut</DialogTitle>
                            <DialogDescription>
                                Dai un nome al dispositivo che userà il token, così potrai revocarlo se lo perdi.
                            </DialogDescription>
                        </DialogHeader>
                        <Form {...form}>
                            <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutate(values))}>
                                <FormField
                                    control={form.control}
                                    name="name"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Nome</FormLabel>
                                            <FormControl>
                                                <Input placeholder="iPhone" {...field}/>
                                            </FormControl>
                                            <FormMessage/>
                                        </FormItem>
                                    )}
                                />
                                <Button type="submit" className="w-full" disabled={isPending}>
                                    {isPending ? <Loader2 className="animate-spin"/> : 'Genera'}
                                </Button>
                            </form>
                        </Form>
                    </>
                )}
            </DialogContent>
        </Dialog>
    )
}

export default CreateShortcutTokenDialog
