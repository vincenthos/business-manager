import { Role } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { listServiceRecords } from "@/services/vehicles.service";
import { VehiclesManager } from "@/components/vehicles-manager";

export default async function VehiclesPage() {
  const user = await requirePageUser();
  const records = await listServiceRecords();

  const rows = records.map((r) => ({
    id: r.id,
    plate: r.vehicle.plate,
    brand: r.vehicle.brand,
    type: r.vehicle.type,
    color: r.vehicle.color,
    ownerName: r.vehicle.customer.name,
    ownerContact: r.vehicle.customer.contact,
    status: r.status,
    concern: r.concern,
    timelineCount: r._count.timeline,
    createdAt: r.createdAt.toISOString(),
  }));

  return (
    <div>
      <h1>Vehicles &amp; Service Records</h1>
      <VehiclesManager initialRecords={rows} isAdmin={user.role === Role.ADMIN} />
    </div>
  );
}
