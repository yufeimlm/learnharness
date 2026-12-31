import { deleteSources, FolderDeletionPendingError, readOrganizationAction, sourceDirectory, SourceDeletionError, SourceOrganizationInputError } from "@/src/server";
import { emit } from "@/src/core";
import { errorResponse } from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET() {
	try { return Response.json(sourceDirectory.read()); }
	catch { return errorResponse(500, "source_org_read_failed", "Could not read source organization."); }
}

export async function DELETE(request: Request) {
	try { return Response.json(await deleteSources(await readOrganizationAction(request))); }
	catch (error) {
		if (error instanceof SourceDeletionError) return Response.json({ error: error.message, code: error.code, ...(error.report ? { report: error.report } : {}) }, { status: error.status });
		if (error instanceof SourceOrganizationInputError) return errorResponse(400, error.code, error.message);
		return errorResponse(500, "source_delete_incomplete", "Could not finish source deletion. Some entries may already have been removed; refresh or retry.");
	} finally {
		emit("sources-changed", {}); emit("chats-changed", {}); emit("activity-changed", {});
	}
}

export async function POST(request: Request) {
	try { return Response.json(sourceDirectory.change(await readOrganizationAction(request))); }
	catch (error) {
		if (error instanceof FolderDeletionPendingError) return Response.json({ error: error.message, code: error.code }, { status: error.status });
		const input = error instanceof SourceOrganizationInputError;
		return input
			? errorResponse(400, error.code, error.message)
			: errorResponse(500, "source_org_save_failed", "Could not save source organization.");
	}
}
