from fastapi import APIRouter

from storage.connection import connect

router = APIRouter()


@router.get("/api/stops/{stop_id}/notices")
def stop_notices(stop_id: str):
    with connect() as db:
        return db.execute(
            "SELECT line, direction, stop_name, observed_time, message FROM alerts "
            "WHERE stop_id = %s AND status = 'approved' ORDER BY reviewed_at DESC",
            (stop_id,),
        ).fetchall()
