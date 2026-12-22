def recover(oracle) -> int:
    info = oracle.info()
    print(info)
    victim = info["victim"]

    # oracle.recruit(h) adds Hospital h to your coalition and returns everything
    # that Hospital h received in the protocol. Print it to see its shape:
    #     print(oracle.recruit(h))
    # You may recruit at most info["recruit_limit"] hospitals, never the victim.

    # TODO: choose a coalition and work out the count of Hospital `victim`.
    # Return the count as a whole number (int) from 1 to 9,999.
    return 0
