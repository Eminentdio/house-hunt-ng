from django.db.models.signals import post_delete
from django.dispatch import receiver

from .models import HouseMedia, HouseVideo


def _delete_file(file_field):
    try:
        if file_field:
            file_field.delete(save=False)
    except OSError:
        pass


@receiver(post_delete, sender=HouseMedia)
def delete_house_media_file(sender, instance, **kwargs):
    _delete_file(instance.image)


@receiver(post_delete, sender=HouseVideo)
def delete_house_video_file(sender, instance, **kwargs):
    _delete_file(instance.file)
