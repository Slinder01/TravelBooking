"use client";

import { toast } from "sonner";
import { deleteRoomClient } from "@/lib/hotel-moderator";
import type { HotelItem } from "@/types/hotels";
import { HotelModeratorAvailabilityTab } from "./moderator/hotel-moderator-availability-tab";
import {
  HotelKpiStrip,
  HotelStudioErrorBanner,
  HotelStudioHeader,
  HotelStudioTabs,
} from "./moderator/hotel-moderator-chrome";
import { HotelModeratorProfileTab } from "./moderator/hotel-moderator-profile-tab";
import { HotelModeratorReservationsTab } from "./moderator/hotel-moderator-reservations-tab";
import { HotelModeratorReviewsTab } from "./moderator/hotel-moderator-reviews-tab";
import { HotelModeratorRoomsTab } from "./moderator/hotel-moderator-rooms-tab";
import { EMPTY_HOTELS } from "./moderator/hotel-moderator-shared";
import { useHotelModeratorDashboard } from "./moderator/use-hotel-moderator";

export function HotelModeratorDashboard({
  initialHotels = EMPTY_HOTELS,
  assignedHotelId,
  currentUserRole,
}: {
  initialHotels?: HotelItem[];
  assignedHotelId?: string;
  currentUserRole?: string;
}) {
  const vm = useHotelModeratorDashboard(initialHotels, assignedHotelId, currentUserRole);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-12 lg:px-[60px] py-10 sm:py-14 space-y-8">
      <HotelStudioHeader
        currentUserRole={currentUserRole}
        selectedHotelId={vm.selectedHotelId}
        propertyOptions={vm.propertyOptions}
        onSelectHotel={vm.selectHotel}
      />

      {vm.selectedHotelId && (
        <HotelKpiStrip
          roomsCount={vm.rooms.length}
          selectedHotel={vm.selectedHotel}
          openDatesCount={vm.openDatesCount}
          blockedDatesCount={vm.blockedDatesCount}
          reservationsCount={vm.reservations.length}
        />
      )}

      {vm.errorMsg && (
        <HotelStudioErrorBanner
          errorMsg={vm.errorMsg}
          onDismiss={() => vm.setErrorMsg(null)}
        />
      )}

      <HotelStudioTabs
        activeTab={vm.activeTab}
        selectedHotelId={vm.selectedHotelId}
        roomsCount={vm.rooms.length}
        reservationsCount={vm.reservations.length}
        reviewsCount={vm.reviews.length}
        onSelectTab={vm.setActiveTab}
      />

      {vm.activeTab === "profile" && (
        <HotelModeratorProfileTab
          selectedHotelId={vm.selectedHotelId}
          selectedHotel={vm.selectedHotel}
          loading={vm.loading}
          isUploadingPhoto={vm.isUploadingPhoto}
          name={vm.name}
          setName={vm.setName}
          city={vm.city}
          setCity={vm.setCity}
          country={vm.country}
          setCountry={vm.setCountry}
          address={vm.address}
          setAddress={vm.setAddress}
          description={vm.description}
          setDescription={vm.setDescription}
          checkInTime={vm.checkInTime}
          setCheckInTime={vm.setCheckInTime}
          checkOutTime={vm.checkOutTime}
          setCheckOutTime={vm.setCheckOutTime}
          imagesText={vm.imagesText}
          setImagesText={vm.setImagesText}
          previewImages={vm.previewImages}
          tiers={vm.tiers}
          setTiers={vm.setTiers}
          onAddTier={vm.addCancellationTier}
          onSaveHotel={vm.handleSaveHotel}
          onSavePolicies={vm.handleSavePolicies}
          onUploadPhoto={vm.handleUploadPhoto}
          onRemovePhoto={vm.handleRemovePhoto}
        />
      )}

      {vm.activeTab === "rooms" && vm.selectedHotelId && (
        <HotelModeratorRoomsTab
          rooms={vm.rooms}
          hotelImages={vm.selectedHotel?.images}
          loading={vm.loading}
          editingRoomId={vm.editingRoomId}
          confirmDeleteRoomId={vm.confirmDeleteRoomId}
          roomNumber={vm.roomNumber}
          setRoomNumber={vm.setRoomNumber}
          roomType={vm.roomType}
          setRoomType={vm.setRoomType}
          beds={vm.beds}
          setBeds={vm.setBeds}
          maxOccupancy={vm.maxOccupancy}
          setMaxOccupancy={vm.setMaxOccupancy}
          pricePerNight={vm.pricePerNight}
          setPricePerNight={vm.setPricePerNight}
          onCancelEdit={() => {
            vm.setEditingRoomId(null);
            vm.setRoomNumber("");
            vm.setRoomType("");
            vm.setBeds(1);
            vm.setMaxOccupancy(2);
            vm.setPricePerNight(1000);
          }}
          onSubmitRoom={vm.handleRoomSubmit}
          onStartEditRoom={(room) => {
            vm.setEditingRoomId(room._id);
            vm.setRoomNumber(room.roomNumber ?? room.name ?? "");
            vm.setRoomType(room.type ?? room.roomType ?? "");
            vm.setBeds(room.beds ?? 1);
            vm.setMaxOccupancy(room.maxOccupancy ?? room.capacity ?? 2);
            vm.setPricePerNight(room.pricePerNight);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onRequestDeleteRoom={vm.setConfirmDeleteRoomId}
          onConfirmDeleteRoom={(roomId) =>
            void vm.runAction(async () => {
              await deleteRoomClient(vm.selectedHotelId, roomId);
              vm.setConfirmDeleteRoomId(null);
              toast.success("Room removed");
              await vm.refreshSelectedHotelData(vm.selectedHotelId);
            }, "Could not remove room.")
          }
        />
      )}

      {vm.activeTab === "availability" && vm.selectedHotelId && (
        <HotelModeratorAvailabilityTab
          loading={vm.loading}
          roomById={vm.roomById}
          roomOptions={vm.roomOptions}
          filterRoomOptions={vm.filterRoomOptions}
          targetRoomId={vm.targetRoomId}
          onSelectTargetRoom={(id) => {
            vm.setTargetRoomId(id);
            const matched = vm.roomById.get(id);
            if (matched?.pricePerNight) vm.setAvailPrice(matched.pricePerNight);
          }}
          availDate={vm.availDate}
          setAvailDate={vm.setAvailDate}
          availStartDate={vm.availStartDate}
          setAvailStartDate={vm.setAvailStartDate}
          availEndDate={vm.availEndDate}
          setAvailEndDate={vm.setAvailEndDate}
          availCount={vm.availCount}
          setAvailCount={vm.setAvailCount}
          availPrice={vm.availPrice}
          setAvailPrice={vm.setAvailPrice}
          isBlocked={vm.isBlocked}
          setIsBlocked={vm.setIsBlocked}
          onCreateAvailability={vm.handleCreateAvailability}
          editingAvailRecord={vm.editingAvailRecord}
          setEditingAvailRecord={vm.setEditingAvailRecord}
          editAvailCount={vm.editAvailCount}
          setEditAvailCount={vm.setEditAvailCount}
          editAvailStartDate={vm.editAvailStartDate}
          setEditAvailStartDate={vm.setEditAvailStartDate}
          editAvailEndDate={vm.editAvailEndDate}
          setEditAvailEndDate={vm.setEditAvailEndDate}
          onSaveAvailabilityEdit={vm.handleSaveAvailabilityEdit}
          onStartEditAvailability={(rec) => {
            vm.setEditingAvailRecord(rec);
            vm.setEditAvailCount(rec.availableCount);
            vm.setEditAvailStartDate("");
            vm.setEditAvailEndDate("");
          }}
          filteredCount={vm.filteredAvailability.length}
          pagedAvailability={vm.pagedAvailability}
          availFilterRoomId={vm.availFilterRoomId}
          onFilterRoomChange={(id) => {
            vm.setAvailFilterRoomId(id);
            vm.setAvailPage(1);
          }}
          availFilterStatus={vm.availFilterStatus}
          onFilterStatusChange={(status) => {
            vm.setAvailFilterStatus(status);
            vm.setAvailPage(1);
          }}
          safeAvailPage={vm.safeAvailPage}
          totalAvailPages={vm.totalAvailPages}
          onPageChange={vm.setAvailPage}
        />
      )}

      {vm.activeTab === "reservations" && vm.selectedHotelId && (
        <HotelModeratorReservationsTab
          totalCount={vm.reservations.length}
          filteredReservations={vm.filteredReservations}
          reservationFilter={vm.reservationFilter}
          onFilterChange={vm.setReservationFilter}
          roomById={vm.roomById}
        />
      )}

      {vm.activeTab === "reviews" && vm.selectedHotelId && (
        <HotelModeratorReviewsTab
          key={vm.selectedHotelId}
          reviews={vm.reviews}
          busyReviewId={vm.busyReviewId}
          onCreateReply={vm.handleCreateReviewReply}
          onUpdateReply={vm.handleUpdateReviewReply}
          onDeleteReply={vm.handleDeleteReviewReply}
        />
      )}
    </div>
  );
}
