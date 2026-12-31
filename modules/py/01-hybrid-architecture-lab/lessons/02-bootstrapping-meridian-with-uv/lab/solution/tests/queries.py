from meridian.query import Query


def reply(**fields: object) -> dict[str, object]:
    """A reply of the model with all six fields. The ones you don't name are null."""
    return dict.fromkeys(Query.model_fields) | fields


def query(**fields: object) -> Query:
    return Query.model_validate(reply(**fields))
