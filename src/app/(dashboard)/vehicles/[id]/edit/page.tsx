import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getServiceRecord } from "@/services/vehicles.service";
import { OwnerEditForm } from "@/components/owner-edit-form";
import { getDictionary } from "@/lib/i18n/locale";

export default async function OwnerEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser();
  const t = await getDictionary();
  const { id } = await params;
  if (!can(user.role, "record:details")) notFound();
  const record = await getServiceRecord(id);
  if (!record) notFound();

  return (
    <div>
      <h1 style={{ marginTop: "0.25rem" }}>
        {t.vehicleDetail.ownerVehicle} &mdash; {record.vehicle.plate}
      </h1>
      <section className="section">
        <OwnerEditForm
          initial={{
            id: record.id,
            plate: record.vehicle.plate,
            ownerName: record.vehicle.customer.name,
            ownerAddress: record.vehicle.customer.address,
            ownerContact: record.vehicle.customer.contact,
            brand: record.vehicle.brand,
            type: record.vehicle.type,
            color: record.vehicle.color,
          }}
        />
      </section>
    </div>
  );
}
