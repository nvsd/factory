import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Drizzle from "@alchemy.run/drizzle"
import * as Planetscale from "@alchemy.run/planetscale"
import * as Alchemy from "alchemy"
import * as RemovalPolicy from "alchemy/RemovalPolicy"
import { Effect, Layer } from "effect"

export const isPreviewStage = (stage: string): boolean => stage !== "prod"

export const FieldNotesCloudStack = Alchemy.Stack(
  "FieldNotesCloud",
  {
    providers: Layer.mergeAll(Cloudflare.providers(), Drizzle.providers()).pipe(
      Layer.provideMerge(Planetscale.providers())
    ),
    state: Cloudflare.state()
  },
  Effect.gen(function* () {
    const { stage } = yield* Alchemy.Stack
    const schema = yield* Drizzle.Schema("FieldNotesSchema", {
      schema: "../../apps/server/src/db/schema.ts",
      out: "./migrations/postgres",
      dialect: "postgres"
    })

    const database = isPreviewStage(stage)
      ? yield* Planetscale.PostgresDatabase.ref("FieldNotesDatabase", { stage: "prod" })
      : yield* Planetscale.PostgresDatabase("FieldNotesDatabase", {
          name: "fieldnotes",
          region: { slug: "us-west" },
          clusterSize: "PS_10",
          migrations: { dir: schema.out, table: "field_notes_migrations" }
        }).pipe(RemovalPolicy.retain())

    const branch = isPreviewStage(stage)
      ? yield* Planetscale.PostgresBranch("FieldNotesBranch", {
          database,
          migrations: { dir: schema.out, table: "field_notes_migrations" }
        })
      : undefined

    const runtimeRole = yield* Planetscale.PostgresRole("FieldNotesRuntimeRole", {
      database,
      ...(branch ? { branch } : {}),
      inheritedRoles: ["pg_read_all_data", "pg_write_all_data"]
    })

    const hyperdrive = yield* Cloudflare.Hyperdrive.Connection("FieldNotesHyperdrive", {
      origin: {
        scheme: "postgres",
        host: runtimeRole.host,
        port: 5432,
        database: "postgres",
        user: runtimeRole.username,
        password: runtimeRole.password
      },
      caching: {
        disabled: true
      }
    })

    const attachments = yield* Cloudflare.R2.Bucket("FieldNotesAttachments", {
      name: `field-notes-attachments-${stage}`
    })

    const zoneId = process.env.CLOUDFLARE_ZONE_ID
    const originPostQuantum = zoneId
      ? yield* Cloudflare.OriginPostQuantumEncryption.OriginPostQuantumEncryption("OriginPqe", {
          zoneId,
          value: "preferred"
        })
      : undefined

    return {
      stage,
      databaseName: database.name,
      branchName: branch?.name ?? "main",
      hyperdriveName: hyperdrive.name,
      attachmentsBucket: attachments.bucketName,
      originPostQuantumEncryption: originPostQuantum?.value ?? "cloudflare-edge-default"
    }
  })
)

export default FieldNotesCloudStack
